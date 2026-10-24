"""Growth, puberty milestones, appointments/check-ups and vaccinations."""

from datetime import date, timedelta

from fastapi import APIRouter
from sqlalchemy import select

from app.deps import DB, CurrentActor
from app.models import Appointment, CareProvider, GrowthEntry, PubertyEvent, Vaccination
from app.permissions import require
from app.routers._common import get_owned
from app.schemas import (
    AppointmentIn,
    AppointmentOut,
    AppointmentUpdate,
    GrowthIn,
    GrowthOut,
    PubertyIn,
    PubertyOut,
    VaccinationGivenIn,
    VaccinationPlanIn,
    VaccinationOut,
)
from app.services.schedules import add_months, seed_vaccinations, sync_screening_appointments

router = APIRouter(prefix="/profiles/{profile_id}", tags=["tracking"])


# ---------------------------------------------------------------- growth


def _growth_out(g: GrowthEntry) -> GrowthOut:
    out = GrowthOut.model_validate(g)
    if g.height_cm and g.weight_kg:
        out.bmi = round(g.weight_kg / (g.height_cm / 100) ** 2, 1)
    return out


@router.get("/growth", response_model=list[GrowthOut])
def list_growth(profile_id: str, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "growth:read")
    rows = db.scalars(select(GrowthEntry).where(GrowthEntry.profile_id == profile_id).order_by(GrowthEntry.measured_on))
    return [_growth_out(g) for g in rows]


@router.post("/growth", response_model=GrowthOut, status_code=201)
def add_growth(profile_id: str, body: GrowthIn, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "growth:write")
    entry = GrowthEntry(profile_id=profile_id, **body.model_dump())
    db.add(entry)
    db.commit()
    return _growth_out(entry)


@router.delete("/growth/{entry_id}", status_code=204)
def delete_growth(profile_id: str, entry_id: str, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "growth:write")
    db.delete(get_owned(db, GrowthEntry, profile_id, entry_id))
    db.commit()


# ---------------------------------------------------------------- puberty


@router.get("/puberty", response_model=list[PubertyOut])
def list_puberty(profile_id: str, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "growth:read")
    return db.scalars(
        select(PubertyEvent).where(PubertyEvent.profile_id == profile_id).order_by(PubertyEvent.occurred_on)
    ).all()


@router.post("/puberty", response_model=PubertyOut, status_code=201)
def add_puberty(profile_id: str, body: PubertyIn, db: DB, actor: CurrentActor):
    """Recording 'onset' unlocks the puberty-stage learning modules for the child."""
    require(db, actor, profile_id, "growth:write")
    event = PubertyEvent(profile_id=profile_id, entered_by=actor.key, **body.model_dump())
    db.add(event)
    db.commit()
    return event


@router.delete("/puberty/{event_id}", status_code=204)
def delete_puberty(profile_id: str, event_id: str, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "growth:write")
    db.delete(get_owned(db, PubertyEvent, profile_id, event_id))
    db.commit()


# ---------------------------------------------------------------- appointments


@router.get("/appointments", response_model=list[AppointmentOut])
def list_appointments(profile_id: str, db: DB, actor: CurrentActor, state: str | None = None, within_days: int | None = None):
    require(db, actor, profile_id, "records:read")
    q = select(Appointment).where(Appointment.profile_id == profile_id)
    if state:
        q = q.where(Appointment.status == state)
    if within_days is not None:
        q = q.where(Appointment.due_on <= date.today() + timedelta(days=within_days))
    return db.scalars(q.order_by(Appointment.due_on)).all()


@router.post("/appointments", response_model=AppointmentOut, status_code=201)
def add_appointment(profile_id: str, body: AppointmentIn, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:write")
    if body.provider_id:
        get_owned(db, CareProvider, profile_id, body.provider_id)
    appt = Appointment(profile_id=profile_id, **body.model_dump())
    db.add(appt)
    db.commit()
    return appt


@router.patch("/appointments/{appointment_id}", response_model=AppointmentOut)
def update_appointment(profile_id: str, appointment_id: str, body: AppointmentUpdate, db: DB, actor: CurrentActor):
    """Marking a recurring appointment 'done' schedules the next one automatically."""
    profile, _ = require(db, actor, profile_id, "records:write")
    appt = get_owned(db, Appointment, profile_id, appointment_id)
    if body.provider_id:
        get_owned(db, CareProvider, profile_id, body.provider_id)
    was_upcoming = appt.status == "upcoming"
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(appt, k, v)
    db.commit()

    if was_upcoming and appt.status == "done" and appt.recurrence_months:
        if appt.rule_key:
            sync_screening_appointments(db, profile)
        else:
            db.add(
                Appointment(
                    profile_id=profile_id,
                    kind=appt.kind,
                    title=appt.title,
                    due_on=add_months(appt.due_on, appt.recurrence_months),
                    recurrence_months=appt.recurrence_months,
                    provider_id=appt.provider_id,
                )
            )
            db.commit()
    return appt


@router.delete("/appointments/{appointment_id}", status_code=204)
def delete_appointment(profile_id: str, appointment_id: str, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:write")
    db.delete(get_owned(db, Appointment, profile_id, appointment_id))
    db.commit()


@router.post("/appointments/sync", response_model=list[AppointmentOut])
def sync_appointments(profile_id: str, db: DB, actor: CurrentActor):
    """(Re)generate recommended routine check-ups for the person's current age."""
    profile, _ = require(db, actor, profile_id, "records:write")
    sync_screening_appointments(db, profile)
    return list_appointments(profile_id, db, actor, state="upcoming")


# ---------------------------------------------------------------- vaccinations


def _vaccine_out(v: Vaccination, today: date) -> VaccinationOut:
    out = VaccinationOut.model_validate(v)
    if v.given_on:
        out.status = "given"
    elif v.done_before_joining:
        out.status = "done_before"
    elif v.due_on < today - timedelta(days=30):
        out.status = "overdue"
    elif v.due_on <= today + timedelta(days=14):
        out.status = "due"
    else:
        out.status = "upcoming"
    return out


@router.get("/vaccinations", response_model=list[VaccinationOut])
def list_vaccinations(profile_id: str, db: DB, actor: CurrentActor):
    profile, _ = require(db, actor, profile_id, "records:read")
    today = date.today()
    rows = db.scalars(select(Vaccination).where(Vaccination.profile_id == profile_id).order_by(Vaccination.due_on))
    return [_vaccine_out(v, today) for v in rows]


@router.post("/vaccinations/seed", response_model=list[VaccinationOut])
def seed_schedule(profile_id: str, db: DB, actor: CurrentActor):
    """Load the IAP schedule (idempotent)."""
    profile, _ = require(db, actor, profile_id, "records:write")
    seed_vaccinations(db, profile)
    return list_vaccinations(profile_id, db, actor)


@router.post("/vaccinations/{vaccination_id}/given", response_model=VaccinationOut)
def mark_given(profile_id: str, vaccination_id: str, body: VaccinationGivenIn, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:write")
    v = get_owned(db, Vaccination, profile_id, vaccination_id)
    v.given_on = body.given_on
    v.done_before_joining = False
    db.commit()
    return _vaccine_out(v, date.today())


@router.patch("/vaccinations/{vaccination_id}", response_model=VaccinationOut)
def plan_vaccination(profile_id: str, vaccination_id: str, body: VaccinationPlanIn, db: DB, actor: CurrentActor):
    """Move a dose's planned date (e.g. to match the paediatrician's appointment)."""
    require(db, actor, profile_id, "records:write")
    v = get_owned(db, Vaccination, profile_id, vaccination_id)
    v.due_on = body.due_on
    db.commit()
    return _vaccine_out(v, date.today())


@router.post("/vaccinations/catch-up", response_model=list[VaccinationOut])
def mark_past_doses_done(profile_id: str, db: DB, actor: CurrentActor):
    """'These were all given': overdue doses become done-before-joining (date unknown)."""
    require(db, actor, profile_id, "records:write")
    today = date.today()
    for v in db.scalars(select(Vaccination).where(Vaccination.profile_id == profile_id, Vaccination.given_on.is_(None))):
        if _vaccine_out(v, today).status == "overdue":
            v.done_before_joining = True
    db.commit()
    return list_vaccinations(profile_id, db, actor)
