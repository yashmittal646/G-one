"""AI assistant.

Conversations are private to whoever started them:
  - the profile's own chats (user_id NULL): the child / adult themselves only, NEVER guardians
  - guardian chats about a child (user_id = guardian): that guardian only
Responses stream as Server-Sent Events.
"""

import json
import logging

from typing import Annotated

from fastapi import APIRouter, Header, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.prompts import (
    HELPLINES,
    adult_system_prompt,
    as_data,
    care_turn_reminder,
    child_system_prompt,
    child_turn_reminder,
    guardian_system_prompt,
    is_online,
    health_summary,
)
from app.ai.providers import AIUnavailable, get_provider, offline_message
from app.ai.safety import screen_child_message
from app.config import get_settings
from app.database import SessionLocal
from app.deps import DB, CurrentActor
from app.limits import ai_use
from app.models import ChatMessage, Conversation, Profile, PubertyEvent, SafetyEvent
from app.permissions import Actor, Role, is_minor, require, resolve_role
from app.schemas import ChatIn, ChatMessageOut, ConversationOut, ConversationPatch
from app.security import age_on
from app.services.medications import allergy_conflicts, recorded_allergies

router = APIRouter(tags=["assistant"])
log = logging.getLogger(__name__)
settings = get_settings()

HISTORY_LIMIT = 30
LANGUAGE_NAMES = {"hi": "Hindi, in Devanagari script (हिन्दी)", "bn": "Bengali, in Bengali script (বাংলা)", "ta": "Tamil, in Tamil script (தமிழ்)",
                  "te": "Telugu, in Telugu script (తెలుగు)", "kn": "Kannada, in Kannada script (ಕನ್ನಡ)"}


def _persona(profile: Profile, role: Role) -> str:
    if role is Role.guardian:
        return "guardian"
    return "child" if is_minor(profile) else "adult"


def _owned_conversation(db: Session, actor: Actor, conversation_id: str) -> tuple[Conversation, Profile, Role]:
    not_found = HTTPException(status.HTTP_404_NOT_FOUND, "Conversation not found")
    conv = db.get(Conversation, conversation_id)
    if conv is None:
        raise not_found
    profile = db.get(Profile, conv.profile_id)
    role, perms = resolve_role(db, actor, profile)
    if conv.user_id is None:
        if role is not Role.self_ or "chat:read" not in perms:
            raise not_found
    elif not (actor.kind == "user" and actor.user_id == conv.user_id and role is Role.guardian):
        raise not_found
    return conv, profile, role


def _scope_filter(actor: Actor, role: Role):
    return Conversation.user_id.is_(None) if role is Role.self_ else Conversation.user_id == actor.user_id


def _chat_access(db: Session, actor: Actor, profile_id: str) -> tuple[Profile, Role]:
    """The person themselves, or a guardian (for their own separate chats about the child)."""
    profile, role = require(db, actor, profile_id, "records:read")
    if role not in (Role.self_, Role.guardian):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Shared access does not include the assistant")
    return profile, role


@router.get("/profiles/{profile_id}/conversations", response_model=list[ConversationOut])
def list_conversations(profile_id: str, db: DB, actor: CurrentActor):
    _, role = _chat_access(db, actor, profile_id)
    return db.scalars(
        select(Conversation)
        .where(Conversation.profile_id == profile_id, _scope_filter(actor, role))
        .order_by(Conversation.created_at.desc())
    ).all()


@router.post("/profiles/{profile_id}/conversations", response_model=ConversationOut, status_code=201)
def start_conversation(profile_id: str, db: DB, actor: CurrentActor):
    profile, role = _chat_access(db, actor, profile_id)
    conv = Conversation(
        profile_id=profile_id,
        user_id=None if role is Role.self_ else actor.user_id,
        persona=_persona(profile, role),
    )
    db.add(conv)
    db.commit()
    return conv


@router.get("/conversations/{conversation_id}/messages", response_model=list[ChatMessageOut])
def get_messages(conversation_id: str, db: DB, actor: CurrentActor):
    conv, _, _ = _owned_conversation(db, actor, conversation_id)
    return conv.messages


@router.patch("/conversations/{conversation_id}", response_model=ConversationOut)
def rename_conversation(conversation_id: str, body: ConversationPatch, db: DB, actor: CurrentActor):
    conv, _, _ = _owned_conversation(db, actor, conversation_id)
    conv.title = body.title.strip()
    db.commit()
    return conv


@router.delete("/conversations/{conversation_id}", status_code=204)
def delete_conversation(conversation_id: str, db: DB, actor: CurrentActor):
    conv, _, _ = _owned_conversation(db, actor, conversation_id)
    db.delete(conv)
    db.commit()


def _system_prompt(db: Session, conv: Conversation, profile: Profile, topic: str = "") -> str:
    if conv.persona == "child":
        puberty_started = bool(
            db.scalar(select(PubertyEvent.id).where(PubertyEvent.profile_id == profile.id, PubertyEvent.milestone == "onset"))
        )
        prompt = child_system_prompt(profile, puberty_started, topic)
        if age_on(profile.dob) >= settings.self_login_age:
            # Teens get answers grounded in their own record (only they can see this chat).
            prompt += "\n\nTheir health record (from the app):\n" + as_data(health_summary(db, profile, include_private=True))
        return prompt
    if conv.persona == "guardian":
        return guardian_system_prompt(profile, health_summary(db, profile))
    return adult_system_prompt(profile, health_summary(db, profile, include_private=True))


def _sse(payload: dict) -> str:
    return f"data: {json.dumps(payload)}\n\n"


@router.post("/conversations/{conversation_id}/messages")
async def send_message(conversation_id: str, body: ChatIn, db: DB, actor: CurrentActor, x_language: Annotated[str, Header()] = "en"):
    """Stream the reply as SSE: {"type":"text","text":...}* then {"type":"done", "safety": {...}|null}."""
    conv, profile, _ = _owned_conversation(db, actor, conversation_id)
    ai_use(actor.key)

    flagged = reminder = None
    if conv.persona == "child":
        flagged = await screen_child_message(body.message, age_on(profile.dob))
        if flagged:
            db.add(SafetyEvent(profile_id=profile.id, conversation_id=conv.id, category=flagged))
        reminder = child_turn_reminder(profile, flagged, body.message)
        # Recent questions too, so a follow-up ("what about girls?") keeps the body facts.
        recent = [m.content for m in conv.messages if m.role == "user"][-3:]
        topic = "\n".join([*recent, body.message]) if not flagged else "private parts"  # safeguarding: always include
        system = _system_prompt(db, conv, profile, topic)
    else:
        system = _system_prompt(db, conv, profile)
        # Deterministic allergy check on medicines named in the question (e.g. Augmentin vs penicillin allergy).
        reminder = care_turn_reminder(allergy_conflicts(recorded_allergies(db, profile.id), [body.message]), age_on(profile.dob))
        # Grown-ups who use G-one in an Indian language get answers in it. (The child window stays in English for now.)
        if (lang := LANGUAGE_NAMES.get(x_language)) is not None:
            reminder = f"{reminder or ''} Write your whole answer in simple {lang}, not in English letters. Keep medicine names, numbers and units as they are.".strip()

    history = [{"role": m.role, "content": m.content} for m in conv.messages[-HISTORY_LIMIT:]]
    history.append({"role": "user", "content": body.message})
    if not conv.messages:
        conv.title = body.message[:60]
    db.add(ChatMessage(conversation_id=conv.id, role="user", content=body.message))
    db.commit()

    def save(parts: list[str], stopped: bool) -> None:
        if parts:
            with SessionLocal() as s:
                text = "".join(parts) + ("\n\n*(stopped)*" if stopped else "")
                s.add(ChatMessage(conversation_id=conv.id, role="assistant", content=text))
                s.commit()

    async def events():
        parts: list[str] = []
        finished = False
        try:
            try:
                async for text in get_provider().stream(system, history, reminder):
                    parts.append(text)
                    yield _sse({"type": "text", "text": text})
            except AIUnavailable as e:
                log.error("AI unavailable: %s", e)
                yield _sse({"type": "error", "message": offline_message(e)})
            finished = True
            save(parts, stopped=False)
            safety = {"category": flagged, "online": is_online(body.message), "helplines": HELPLINES} if flagged else None
            yield _sse({"type": "done", "safety": safety})
        finally:
            # The user pressed Stop (client disconnected): keep what was written so far.
            if not finished:
                save(parts, stopped=True)

    return StreamingResponse(events(), media_type="text/event-stream", headers={"X-Accel-Buffering": "no"})


@router.get("/profiles/{profile_id}/safety-events")
def safety_events(profile_id: str, db: DB, actor: CurrentActor):
    """Only the child themselves can see these - so the app can gently re-offer help later."""
    require(db, actor, profile_id, "chat:read")
    rows = db.scalars(
        select(SafetyEvent).where(SafetyEvent.profile_id == profile_id).order_by(SafetyEvent.created_at.desc())
    )
    return {"helplines": HELPLINES, "events": [{"category": r.category, "at": r.created_at} for r in rows]}
