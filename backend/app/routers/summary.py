"""Emergency card (with public QR link), timeline, full data export and AI doctor-visit summary."""

import secrets
from datetime import date, datetime

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.prompts import as_data, health_summary
from app.ai.providers import AIUnavailable, get_provider
from app.ai.untrusted import entry
from app.deps import DB, CurrentActor
from app.models import (
    Appointment,
    CareProvider,
    Conversation,
    CycleEntry,
    Document,
    FamilyHistory,
    GrowthEntry,
    LabResult,
    MedicalRecord,
    Medication,
    MoodEntry,
    Prescription,
    Profile,
    PubertyEvent,
    RecordKind,
    SymptomLog,
    Vaccination,
    VitalReading,
)
from app.limits import ai_use
from app.permissions import Role, not_shared, require, resolve_role
from app.schemas import EmergencyCard, EmergencyLinkOut, EmergencyLinkState, TimelineItem
from app.security import age_on
from app.services.medications import is_active

router = APIRouter(tags=["summary"])


# ---------------------------------------------------------------- emergency card


def build_card(db: Session, profile: Profile) -> EmergencyCard:
    records = db.scalars(select(MedicalRecord).where(MedicalRecord.profile_id == profile.id)).all()
    today = date.today()
    meds = [m for m in db.scalars(select(Medication).where(Medication.profile_id == profile.id)) if is_active(m, today)]
    doctors = db.scalars(select(CareProvider).where(CareProvider.profile_id == profile.id)).all()
    return EmergencyCard(
        name=profile.display_name,
        age=age_on(profile.dob),
        sex=profile.sex,
        blood_group=profile.blood_group,
        allergies=[r.title for r in records if r.kind == RecordKind.allergy],
        conditions=[r.title for r in records if r.kind == RecordKind.condition and r.ended_on is None],
        current_medications=[f"{m.name} {m.dose or ''}".strip() for m in meds],
        emergency_contacts=profile.emergency_contacts or [],
        doctors=[f"{d.name} ({d.specialty}) {d.phone or ''}".strip() for d in doctors if d.specialty],
    )


@router.get("/profiles/{profile_id}/emergency-card", response_model=EmergencyCard)
def emergency_card(profile_id: str, db: DB, actor: CurrentActor):
    profile, _ = require(db, actor, profile_id, "records:read")
    return build_card(db, profile)


@router.get("/profiles/{profile_id}/emergency-link", response_model=EmergencyLinkState)
def get_emergency_link(profile_id: str, db: DB, actor: CurrentActor):
    profile, role = require(db, actor, profile_id, "records:write")
    not_shared(role)
    t = profile.emergency_token
    return EmergencyLinkState(token=t, path=f"/emergency/{t}" if t else None)


@router.post("/profiles/{profile_id}/emergency-link", response_model=EmergencyLinkOut)
def create_emergency_link(profile_id: str, db: DB, actor: CurrentActor):
    """Creates (or rotates) a secret link to a read-only emergency card - print it as a QR code."""
    profile, role = require(db, actor, profile_id, "records:write")
    not_shared(role)
    profile.emergency_token = secrets.token_urlsafe(24)
    db.commit()
    return EmergencyLinkOut(token=profile.emergency_token, path=f"/emergency/{profile.emergency_token}")


@router.delete("/profiles/{profile_id}/emergency-link", status_code=204)
def revoke_emergency_link(profile_id: str, db: DB, actor: CurrentActor):
    profile, role = require(db, actor, profile_id, "records:write")
    not_shared(role)
    profile.emergency_token = None
    db.commit()


@router.get("/emergency/{token}", response_model=EmergencyCard)
def public_emergency_card(token: str, db: DB):
    """No login: anyone with the QR code (e.g. a paramedic) can see the card."""
    profile = db.scalar(select(Profile).where(Profile.emergency_token == token)) if len(token) >= 20 else None
    if profile is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Card not found")
    return build_card(db, profile)


# ---------------------------------------------------------------- timeline

MILESTONE_TITLES = {
    "onset": "Puberty started",
    "first_period": "First period",
    "voice_change": "Voice started changing",
    "growth_spurt": "Growth spurt",
    "other": "Growing-up milestone",
}


@router.get("/profiles/{profile_id}/timeline", response_model=list[TimelineItem])
def timeline(
    profile_id: str,
    db: DB,
    actor: CurrentActor,
    since: date | None = None,
    until: date | None = None,
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0, le=100_000),
):
    """Everything that happened, newest first: illnesses, prescriptions, reports, checkups, vaccines..."""
    profile, _ = require(db, actor, profile_id, "records:read")
    growth = "growth:read" in resolve_role(db, actor, profile)[1]
    pid = profile_id
    items: list[TimelineItem] = []

    for r in db.scalars(select(MedicalRecord).where(MedicalRecord.profile_id == pid, MedicalRecord.started_on.is_not(None))):
        items.append(TimelineItem(on=r.started_on, kind=r.kind, title=r.title, detail=r.notes, ref_id=r.id))
    for p in db.scalars(select(Prescription).where(Prescription.profile_id == pid)):
        meds = ", ".join(m.get("name", "") for m in p.medications)
        title = f"Prescription{' - ' + p.diagnosis if p.diagnosis else ''}"
        items.append(TimelineItem(on=p.prescribed_on, kind="prescription", title=title, detail=meds or None, ref_id=p.id))
    for d in db.scalars(select(Document).where(Document.profile_id == pid, Document.kind != "prescription")):
        items.append(TimelineItem(on=d.document_date or d.created_at.date(), kind=f"document_{d.kind}", title=d.title, ref_id=d.id))
    for a in db.scalars(select(Appointment).where(Appointment.profile_id == pid, Appointment.status == "done")):
        items.append(TimelineItem(on=a.due_on, kind=f"appointment_{a.kind}", title=a.title, detail=a.notes, ref_id=a.id))
    for v in db.scalars(select(Vaccination).where(Vaccination.profile_id == pid, Vaccination.given_on.is_not(None))):
        items.append(TimelineItem(on=v.given_on, kind="vaccination", title=f"{v.vaccine} (dose {v.dose})", ref_id=v.id))
    for s in db.scalars(select(SymptomLog).where(SymptomLog.profile_id == pid)):
        items.append(TimelineItem(on=s.started_on, kind="symptom", title=s.symptom, detail=f"severity {s.severity}/5", ref_id=s.id))
    for e in db.scalars(select(PubertyEvent).where(PubertyEvent.profile_id == pid)) if growth else ():
        items.append(TimelineItem(on=e.occurred_on, kind="puberty", title=MILESTONE_TITLES.get(e.milestone, e.milestone.replace("_", " ").capitalize()), ref_id=e.id))
    for g in db.scalars(select(GrowthEntry).where(GrowthEntry.profile_id == pid)) if growth else ():
        parts = [f"{g.height_cm} cm" if g.height_cm else "", f"{g.weight_kg} kg" if g.weight_kg else ""]
        items.append(TimelineItem(on=g.measured_on, kind="growth", title="Height & weight", detail=" / ".join(p for p in parts if p), ref_id=g.id))

    if since:
        items = [i for i in items if i.on >= since]
    if until:
        items = [i for i in items if i.on <= until]
    items.sort(key=lambda i: i.on, reverse=True)
    return items[offset : offset + limit]


# ---------------------------------------------------------------- export


def _rows(db: Session, model, profile_id: str) -> list[dict]:
    cols = [c.key for c in model.__table__.columns]
    return [{c: getattr(r, c) for c in cols} for r in db.scalars(select(model).where(model.profile_id == profile_id))]


@router.get("/profiles/{profile_id}/export")
def export_data(profile_id: str, db: DB, actor: CurrentActor):
    """Everything about this person as JSON. Private areas (chats, periods, mood) only for the person themselves."""
    profile, role = require(db, actor, profile_id, "records:read")
    growth = "growth:read" in resolve_role(db, actor, profile)[1]
    data = {
        "exported_at": datetime.now().isoformat(),
        "profile": {c.key: getattr(profile, c.key) for c in Profile.__table__.columns
                    if c.key not in {"claim_code_hash", "claim_code_expires", "emergency_token", "owner_user_id"}},
    }
    for name, model in {
        "medical_records": MedicalRecord, "documents": Document, "prescriptions": Prescription,
        "lab_results": LabResult, "medications": Medication, "vitals": VitalReading, "symptoms": SymptomLog,
        "family_history": FamilyHistory, "care_providers": CareProvider, "growth": GrowthEntry,
        "puberty": PubertyEvent, "appointments": Appointment, "vaccinations": Vaccination,
    }.items():
        if name in ("growth", "puberty") and not growth:
            continue
        data[name] = _rows(db, model, profile_id)
    if role is Role.self_:
        data["cycle"] = _rows(db, CycleEntry, profile_id)
        data["mood"] = _rows(db, MoodEntry, profile_id)
        convs = db.scalars(select(Conversation).where(Conversation.profile_id == profile_id, Conversation.user_id.is_(None)))
        data["conversations"] = [
            {"title": c.title, "created_at": c.created_at,
             "messages": [{"role": m.role, "content": m.content, "at": m.created_at} for m in c.messages]}
            for c in convs
        ]
    return data


# ---------------------------------------------------------------- doctor-visit summary


class VisitSummaryIn(BaseModel):
    reason: str | None = Field(default=None, max_length=300)  # "persistent cough", "annual check-up"...


class VisitSummaryOut(BaseModel):
    summary: str
    relevant_history: list[str]
    questions_to_ask: list[str]
    bring_along: list[str]
    facts: str  # the raw record the summary was built from


_VISIT_SCHEMA = {
    "type": "object",
    "properties": {
        "summary": {"type": "string"},
        "relevant_history": {"type": "array", "items": {"type": "string"}},
        "questions_to_ask": {"type": "array", "items": {"type": "string"}},
        "bring_along": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["summary", "relevant_history", "questions_to_ask", "bring_along"],
    "additionalProperties": False,
}

_VISIT_SYSTEM = """You prepare a concise one-page brief for a doctor's appointment from a patient's home health record.
Be factual: only use information in the record, never invent values or diagnoses. summary: 3-5 sentences a
doctor can read in 30 seconds. relevant_history: short bullet facts most relevant to the visit reason, including
allergies, current medicines and abnormal (LOW/HIGH) results; say plainly when something is "none recorded".
If vaccines are past due with no record, say so and suggest bringing the vaccination card.
questions_to_ask: 3-6 specific questions the patient/parent could ask about THIS record and visit reason (not
generic ones). bring_along: documents or items to bring."""


@router.post("/profiles/{profile_id}/visit-summary", response_model=VisitSummaryOut)
async def visit_summary(profile_id: str, body: VisitSummaryIn, db: DB, actor: CurrentActor):
    profile, role = require(db, actor, profile_id, "records:read")
    not_shared(role)
    ai_use(actor.key)
    facts = health_summary(db, profile, include_private=role is Role.self_)
    prompt = f"Visit reason: {body.reason or 'general consultation'}\n\nPatient: {entry(profile.display_name)}, " \
             f"{age_on(profile.dob)} years, {profile.sex}\n\nRecord:\n{as_data(facts)}"
    try:
        result = await get_provider().json(_VISIT_SYSTEM, prompt, _VISIT_SCHEMA)
    except AIUnavailable:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "The assistant is offline right now. Please try again later.")
    try:
        return VisitSummaryOut(**result, facts=facts)
    except (TypeError, ValueError):
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "The assistant's answer was incomplete. Please try again.")

