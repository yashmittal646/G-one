"""Care team, medications & dose tracking, vitals, symptom diary, family history."""

from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select

from app.deps import DB, CurrentActor
from app.models import (
    CareProvider,
    DoseLog,
    FamilyHistory,
    Medication,
    Prescription,
    SymptomLog,
    VitalKind,
    VitalReading,
)
from app.permissions import require
from app.routers._common import get_owned
from app.schemas import (
    AdherenceOut,
    DoseIn,
    DoseOut,
    FamilyHistoryIn,
    FamilyHistoryOut,
    FromPrescriptionIn,
    MedicationIn,
    MedicationOut,
    ProviderIn,
    ProviderOut,
    SymptomIn,
    SymptomOut,
    VitalIn,
    VitalOut,
)
from app.security import age_on
from app.services.medications import (
    allergy_warnings,
    dose_status,
    is_active,
    load_logs,
    times_from_frequency,
)
from app.services.schedules import FAMILY_CONDITIONS, sync_screening_appointments
from app.services.vitals import UNITS, flag

router = APIRouter(prefix="/profiles/{profile_id}", tags=["care"])


# ---------------------------------------------------------------- care team


@router.get("/providers", response_model=list[ProviderOut])
def list_providers(profile_id: str, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:read")
    return db.scalars(select(CareProvider).where(CareProvider.profile_id == profile_id).order_by(CareProvider.name)).all()


@router.post("/providers", response_model=ProviderOut, status_code=201)
def add_provider(profile_id: str, body: ProviderIn, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:write")
    provider = CareProvider(profile_id=profile_id, **body.model_dump())
    db.add(provider)
    db.commit()
    return provider


@router.put("/providers/{provider_id}", response_model=ProviderOut)
def update_provider(profile_id: str, provider_id: str, body: ProviderIn, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:write")
    provider = get_owned(db, CareProvider, profile_id, provider_id)
    for k, v in body.model_dump().items():
        setattr(provider, k, v)
    db.commit()
    return provider


@router.delete("/providers/{provider_id}", status_code=204)
def delete_provider(profile_id: str, provider_id: str, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:write")
    db.delete(get_owned(db, CareProvider, profile_id, provider_id))
    db.commit()


# ---------------------------------------------------------------- medications


def _med_out(med: Medication) -> MedicationOut:
    out = MedicationOut.model_validate(med)
    out.active = is_active(med, date.today())
    return out


@router.get("/medications", response_model=list[MedicationOut])
def list_medications(profile_id: str, db: DB, actor: CurrentActor, active_only: bool = False):
    require(db, actor, profile_id, "records:read")
    meds = db.scalars(
        select(Medication).where(Medication.profile_id == profile_id).order_by(Medication.start_on.desc())
    ).all()
    out = [_med_out(m) for m in meds]
    return [m for m in out if m.active] if active_only else out


@router.post("/medications", response_model=MedicationOut, status_code=201)
def add_medication(profile_id: str, body: MedicationIn, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:write")
    if body.prescription_id:
        get_owned(db, Prescription, profile_id, body.prescription_id)
    if body.end_on and body.end_on < body.start_on:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "end_on is before start_on")
    med = Medication(profile_id=profile_id, **{**body.model_dump(), "times": sorted(set(body.times))})
    db.add(med)
    db.commit()
    return _med_out(med)


@router.post("/prescriptions/{prescription_id}/medications", response_model=list[MedicationOut], status_code=201)
def medications_from_prescription(
    profile_id: str, prescription_id: str, body: FromPrescriptionIn, db: DB, actor: CurrentActor
):
    """Create dose schedules from a prescription ('1-0-1', 'BD', 'TDS', 'HS'... are understood)."""
    require(db, actor, profile_id, "records:write")
    rx = get_owned(db, Prescription, profile_id, prescription_id)
    start = body.start_on or rx.prescribed_on
    meds = []
    for m in rx.medications:
        days = m.get("days")
        med = Medication(
            profile_id=profile_id,
            prescription_id=rx.id,
            name=m["name"],
            dose=m.get("dose"),
            times=times_from_frequency(m.get("frequency")),
            start_on=start,
            end_on=start + timedelta(days=days - 1) if days else None,
        )
        db.add(med)
        meds.append(med)
    db.commit()
    return [_med_out(m) for m in meds]


@router.put("/medications/{medication_id}", response_model=MedicationOut)
def update_medication(profile_id: str, medication_id: str, body: MedicationIn, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:write")
    med = get_owned(db, Medication, profile_id, medication_id)
    for k, v in body.model_dump().items():
        setattr(med, k, v)
    med.times = sorted(set(body.times))
    db.commit()
    return _med_out(med)


@router.post("/medications/{medication_id}/stop", response_model=MedicationOut)
def stop_medication(profile_id: str, medication_id: str, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:write")
    med = get_owned(db, Medication, profile_id, medication_id)
    med.stopped = True
    med.end_on = min(med.end_on or date.today(), date.today() - timedelta(days=1))
    db.commit()
    return _med_out(med)


@router.delete("/medications/{medication_id}", status_code=204)
def delete_medication(profile_id: str, medication_id: str, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:write")
    db.delete(get_owned(db, Medication, profile_id, medication_id))
    db.commit()


@router.get("/doses", response_model=list[DoseOut])
def doses_for_day(profile_id: str, db: DB, actor: CurrentActor, on: date | None = None):
    """Checklist of doses for a day (default today), with pending/taken/skipped/missed status."""
    require(db, actor, profile_id, "records:read")
    on = on or date.today()
    meds = [
        m for m in db.scalars(select(Medication).where(Medication.profile_id == profile_id)) if is_active(m, on)
    ]
    logs = load_logs(db, [m.id for m in meds], on, on)
    now = datetime.now()
    doses = [
        DoseOut(
            medication_id=m.id,
            name=m.name,
            dose=m.dose,
            instructions=m.instructions,
            slot=slot,
            status=dose_status(m, on, slot, logs, now),
        )
        for m in meds
        for slot in m.times
    ]
    return sorted(doses, key=lambda d: (d.slot, d.name))


@router.post("/medications/{medication_id}/doses", status_code=204)
def log_dose(profile_id: str, medication_id: str, body: DoseIn, db: DB, actor: CurrentActor):
    """Children and teens can tick off their own doses too."""
    require(db, actor, profile_id, "records:read")
    med = get_owned(db, Medication, profile_id, medication_id)
    if body.slot not in med.times or not is_active(med, body.scheduled_on):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "No such dose scheduled")
    if body.scheduled_on > date.today():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Can't log a future dose")
    log = db.scalar(
        select(DoseLog).where(
            DoseLog.medication_id == med.id, DoseLog.scheduled_on == body.scheduled_on, DoseLog.slot == body.slot
        )
    )
    if log is None:
        log = DoseLog(medication_id=med.id, scheduled_on=body.scheduled_on, slot=body.slot, logged_by=actor.key, status=body.status)
        db.add(log)
    log.status, log.logged_by = body.status, actor.key
    db.commit()


@router.get("/medications/adherence", response_model=list[AdherenceOut])
def adherence(profile_id: str, db: DB, actor: CurrentActor, days: int = Query(30, ge=1, le=366)):
    require(db, actor, profile_id, "records:read")
    end = date.today()
    start = end - timedelta(days=days - 1)
    meds = db.scalars(select(Medication).where(Medication.profile_id == profile_id)).all()
    logs = load_logs(db, [m.id for m in meds], start, end)
    now = datetime.now()
    out = []
    for med in meds:
        counts = {"taken": 0, "skipped": 0, "missed": 0, "pending": 0}
        day = max(start, med.start_on)
        while day <= end:
            if is_active(med, day):
                for slot in med.times:
                    counts[dose_status(med, day, slot, logs, now)] += 1
            day += timedelta(days=1)
        due = counts["taken"] + counts["skipped"] + counts["missed"]
        if due or counts["pending"]:
            out.append(
                AdherenceOut(
                    medication_id=med.id,
                    name=med.name,
                    scheduled=due,
                    taken=counts["taken"],
                    skipped=counts["skipped"],
                    missed=counts["missed"],
                    adherence_pct=round(100 * counts["taken"] / due, 1) if due else None,
                )
            )
    return out


@router.get("/medications/check")
def check_allergies(profile_id: str, name: str, db: DB, actor: CurrentActor):
    """Quick check of a medicine name against recorded allergies before adding it."""
    require(db, actor, profile_id, "records:read")
    return {"warnings": allergy_warnings(db, profile_id, [name])}


# ---------------------------------------------------------------- vitals


def _vital_out(v: VitalReading, age: int) -> VitalOut:
    out = VitalOut.model_validate(v)
    out.flag = flag(v.kind, v.value, v.value2, age)
    out.unit = UNITS[v.kind]
    return out


@router.get("/vitals", response_model=list[VitalOut])
def list_vitals(
    profile_id: str, db: DB, actor: CurrentActor, kind: VitalKind | None = None, days: int | None = Query(None, ge=1, le=36500)
):
    """Filter by kind for a graph; `days` limits to recent readings."""
    profile, _ = require(db, actor, profile_id, "records:read")
    q = select(VitalReading).where(VitalReading.profile_id == profile_id)
    if kind:
        q = q.where(VitalReading.kind == kind)
    if days:
        q = q.where(VitalReading.measured_at >= datetime.now(timezone.utc) - timedelta(days=days))
    age = age_on(profile.dob)
    return [_vital_out(v, age) for v in db.scalars(q.order_by(VitalReading.measured_at))]


@router.post("/vitals", response_model=VitalOut, status_code=201)
def add_vital(profile_id: str, body: VitalIn, db: DB, actor: CurrentActor):
    profile, _ = require(db, actor, profile_id, "growth:write")
    if body.kind == VitalKind.blood_pressure and body.value2 is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Blood pressure needs value (systolic) and value2 (diastolic)")
    reading = VitalReading(profile_id=profile_id, **body.model_dump())
    db.add(reading)
    db.commit()
    return _vital_out(reading, age_on(profile.dob))


@router.delete("/vitals/{reading_id}", status_code=204)
def delete_vital(profile_id: str, reading_id: str, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "growth:write")
    db.delete(get_owned(db, VitalReading, profile_id, reading_id))
    db.commit()


# ---------------------------------------------------------------- symptom diary


@router.get("/symptoms", response_model=list[SymptomOut])
def list_symptoms(profile_id: str, db: DB, actor: CurrentActor, ongoing: bool = False):
    require(db, actor, profile_id, "records:read")
    q = select(SymptomLog).where(SymptomLog.profile_id == profile_id)
    if ongoing:
        q = q.where(SymptomLog.ended_on.is_(None))
    return db.scalars(q.order_by(SymptomLog.started_on.desc())).all()


@router.post("/symptoms", response_model=SymptomOut, status_code=201)
def add_symptom(profile_id: str, body: SymptomIn, db: DB, actor: CurrentActor):
    """Kids can log 'my tummy hurts' themselves - so this needs only growth:write."""
    require(db, actor, profile_id, "growth:write")
    log = SymptomLog(profile_id=profile_id, logged_by=actor.key, **body.model_dump())
    db.add(log)
    db.commit()
    return log


@router.put("/symptoms/{symptom_id}", response_model=SymptomOut)
def update_symptom(profile_id: str, symptom_id: str, body: SymptomIn, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "growth:write")
    log = get_owned(db, SymptomLog, profile_id, symptom_id)
    for k, v in body.model_dump().items():
        setattr(log, k, v)
    db.commit()
    return log


@router.delete("/symptoms/{symptom_id}", status_code=204)
def delete_symptom(profile_id: str, symptom_id: str, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "growth:write")
    db.delete(get_owned(db, SymptomLog, profile_id, symptom_id))
    db.commit()


# ---------------------------------------------------------------- family history


@router.get("/family-history", response_model=list[FamilyHistoryOut])
def list_family_history(profile_id: str, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:read")
    return db.scalars(select(FamilyHistory).where(FamilyHistory.profile_id == profile_id)).all()


@router.get("/family-history/conditions", response_model=list[str])
def family_conditions(profile_id: str, actor: CurrentActor):
    """Conditions the screening rules understand."""
    return sorted(FAMILY_CONDITIONS)


@router.post("/family-history", response_model=FamilyHistoryOut, status_code=201)
def add_family_history(profile_id: str, body: FamilyHistoryIn, db: DB, actor: CurrentActor):
    """Adding e.g. 'diabetes' brings forward the matching screening tests."""
    profile, _ = require(db, actor, profile_id, "records:write")
    if body.condition not in FAMILY_CONDITIONS:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"condition must be one of {sorted(FAMILY_CONDITIONS)}")
    entry = FamilyHistory(profile_id=profile_id, **body.model_dump())
    db.add(entry)
    db.commit()
    sync_screening_appointments(db, profile)
    return entry


@router.delete("/family-history/{entry_id}", status_code=204)
def delete_family_history(profile_id: str, entry_id: str, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:write")
    db.delete(get_owned(db, FamilyHistory, profile_id, entry_id))
    db.commit()
