"""Child window: buddy (mascot) and language preferences, English learning, and leaving kid mode."""

import time
from datetime import date

from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import select

from app.deps import DB, CurrentActor
from app.models import User, WordLearned
from app.permissions import Role, require
from app.routers.auth import _check_throttle, _failures, user_token
from app.routers.profiles import to_out
from app.schemas import EnglishOut, ExitKidModeIn, LearnedWord, LearnWordIn, PreferencesIn, ProfileOut, TokenOut, WordCard
from app.security import age_on, verify_secret
from app.services.personal import COLORS, DISLIKES, INTERESTS, MAX_INTERESTS
from app.services.english import BY_WORD, LANGUAGES, SPEECH_LOCALE, card, glossary, streak, word_of_the_day

router = APIRouter(tags=["child window"])

MASCOTS = ("fox", "panda", "owl", "dino", "cat", "unicorn", "robot", "turtle", "dolphin", "lion", "moon", "leaf")


@router.patch("/profiles/{profile_id}/preferences", response_model=ProfileOut)
def set_preferences(profile_id: str, body: PreferencesIn, db: DB, actor: CurrentActor):
    """The child picks their buddy; the child or a guardian sets the home language."""
    profile, role = require(db, actor, profile_id, "learning:read")
    if role not in (Role.self_, Role.guardian):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not allowed")
    if body.mascot is not None:
        if body.mascot not in MASCOTS:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown buddy")
        profile.mascot = body.mascot
    if body.voice_input is not None:
        if role is not Role.guardian:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Only a grown-up can turn talking on")
        profile.voice_input = body.voice_input
    if body.home_language is not None:
        profile.home_language = body.home_language
    if body.interests is not None:
        if bad := set(body.interests) - INTERESTS.keys():
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f"Unknown interest: {', '.join(sorted(bad))}")
        profile.interests = list(dict.fromkeys(body.interests))[:MAX_INTERESTS]
    if body.dislikes is not None:
        if bad := set(body.dislikes) - DISLIKES.keys() - INTERESTS.keys():
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f"Unknown dislike: {', '.join(sorted(bad))}")
        profile.dislikes = list(dict.fromkeys(body.dislikes))
    # Something can't be both loved and disliked: the latest choice wins.
    if body.interests is not None:
        profile.dislikes = [d for d in profile.dislikes or [] if d not in profile.interests]
    elif body.dislikes is not None:
        profile.interests = [i for i in profile.interests or [] if i not in profile.dislikes]
    if body.kid_color is not None:
        if body.kid_color not in COLORS:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown colour")
        profile.kid_color = body.kid_color
    db.commit()
    return to_out(profile, role)


# ---------------------------------------------------------------- English


def _learned(db, profile_id: str) -> list[WordLearned]:
    return db.scalars(
        select(WordLearned).where(WordLearned.profile_id == profile_id).order_by(WordLearned.learned_on.desc())
    ).all()


@router.get("/profiles/{profile_id}/english", response_model=EnglishOut)
def english(profile_id: str, db: DB, actor: CurrentActor):
    profile, _ = require(db, actor, profile_id, "learning:read")
    lang = profile.home_language or "en"
    age = age_on(profile.dob)
    today = date.today()
    rows = _learned(db, profile_id)
    known = {r.word for r in rows}
    learned_today = {r.word for r in rows if r.learned_on == today}
    # Learning today's word shouldn't swap it for a new one mid-day.
    word = word_of_the_day(profile.id, age, known - learned_today, today, profile.interests or [], profile.dislikes or [])
    return EnglishOut(
        home_language=lang,
        language_name=LANGUAGES.get(lang, "English"),
        speech_locale=SPEECH_LOCALE.get(lang, "en-IN"),
        today=WordCard(**card(word, lang)),
        today_learned=word.word in known,
        learned=[LearnedWord(**card(BY_WORD[r.word], lang), learned_on=r.learned_on) for r in rows if r.word in BY_WORD],
        streak=streak({r.learned_on for r in rows}, today),
        glossary=[WordCard(**c) for c in glossary(lang, age)],
    )


@router.post("/profiles/{profile_id}/english/learned", status_code=204)
def learn_word(profile_id: str, body: LearnWordIn, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "learning:write")
    if body.word not in BY_WORD:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Unknown word")
    exists = db.scalar(select(WordLearned.id).where(WordLearned.profile_id == profile_id, WordLearned.word == body.word))
    if not exists:
        db.add(WordLearned(profile_id=profile_id, word=body.word, learned_on=date.today()))
        db.commit()


# ---------------------------------------------------------------- leaving kid mode


@router.post("/auth/exit-kid-mode", response_model=TokenOut)
def exit_kid_mode(body: ExitKidModeIn, request: Request, db: DB, actor: CurrentActor):
    """The grown-up who started a child session types their password to get their own session back."""
    if actor.kind != "child" or not actor.started_by:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Not in kid mode")
    key = f"kid-exit|{actor.profile_id}|{request.client.host if request.client else '-'}"
    _check_throttle(key)
    user = db.get(User, actor.started_by)
    if user is None or not verify_secret(body.password, user.password_hash):
        _failures[key].append(time.monotonic())
        # 403, not 401: the app treats 401 as "session expired" and would sign the child out.
        raise HTTPException(status.HTTP_403_FORBIDDEN, "That's not the right password")
    _failures.pop(key, None)
    return user_token(user)
