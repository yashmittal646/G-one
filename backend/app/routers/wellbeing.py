"""Private wellbeing: period tracking and mood check-ins, plus the person's own sharing settings.

Only the person can write these. Guardians can read them only if the person turns sharing on.
"""

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.deps import DB, CurrentActor
from app.models import CycleEntry, MoodEntry
from app.permissions import require
from app.routers._common import get_owned
from app.schemas import CycleIn, CycleInsights, CycleOut, MoodIn, MoodOut, MoodSummary, PrivacyIn, PrivacyOut
from app.services.wellbeing import cycle_insights, mood_summary
from app.security import age_on

router = APIRouter(prefix="/profiles/{profile_id}", tags=["wellbeing"])


@router.get("/privacy", response_model=PrivacyOut)
def get_privacy(profile_id: str, db: DB, actor: CurrentActor):
    profile, _ = require(db, actor, profile_id, "chat:read")  # self only
    return profile


@router.patch("/privacy", response_model=PrivacyOut)
def set_privacy(profile_id: str, body: PrivacyIn, db: DB, actor: CurrentActor):
    profile, _ = require(db, actor, profile_id, "chat:write")  # self only
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(profile, k, v)
    db.commit()
    return profile


# ---------------------------------------------------------------- periods


@router.get("/cycle", response_model=CycleInsights)
def get_cycle(profile_id: str, db: DB, actor: CurrentActor):
    profile, _ = require(db, actor, profile_id, "cycle:read")
    entries = db.scalars(select(CycleEntry).where(CycleEntry.profile_id == profile_id)).all()
    return cycle_insights(list(entries), age_on(profile.dob))


@router.post("/cycle", response_model=CycleOut, status_code=201)
def add_cycle(profile_id: str, body: CycleIn, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "cycle:write")
    if body.end_on and body.end_on < body.start_on:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "end_on is before start_on")
    entry = CycleEntry(profile_id=profile_id, **body.model_dump())
    db.add(entry)
    db.commit()
    return entry


@router.put("/cycle/{entry_id}", response_model=CycleOut)
def update_cycle(profile_id: str, entry_id: str, body: CycleIn, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "cycle:write")
    entry = get_owned(db, CycleEntry, profile_id, entry_id)
    for k, v in body.model_dump().items():
        setattr(entry, k, v)
    db.commit()
    return entry


@router.delete("/cycle/{entry_id}", status_code=204)
def delete_cycle(profile_id: str, entry_id: str, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "cycle:write")
    db.delete(get_owned(db, CycleEntry, profile_id, entry_id))
    db.commit()


# ---------------------------------------------------------------- mood


@router.get("/mood", response_model=MoodSummary)
def get_mood(profile_id: str, db: DB, actor: CurrentActor):
    _, role = require(db, actor, profile_id, "mood:read")
    entries = db.scalars(select(MoodEntry).where(MoodEntry.profile_id == profile_id)).all()
    return mood_summary(list(entries), role)


@router.put("/mood", response_model=MoodOut)
def log_mood(profile_id: str, body: MoodIn, db: DB, actor: CurrentActor):
    """One check-in per day; logging again the same day updates it."""
    require(db, actor, profile_id, "mood:write")
    entry = db.scalar(select(MoodEntry).where(MoodEntry.profile_id == profile_id, MoodEntry.logged_on == body.logged_on))
    if entry is None:
        entry = MoodEntry(profile_id=profile_id, **body.model_dump())
        db.add(entry)
    else:
        for k, v in body.model_dump().items():
            setattr(entry, k, v)
    db.commit()
    return entry
