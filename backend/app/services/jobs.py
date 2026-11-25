"""Daily background job: reminders, newly unlocked modules, age transitions (14 and 18)."""

import logging
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import SessionLocal
from app.models import Appointment, CycleEntry, Medication, ModuleProgress, MoodEntry, Notification, Profile, Vaccination
from app.permissions import Role
from app.security import add_years, age_on
from app.services import alerts, reminders, sessions
from app.services.modules import unlocked_modules
from app.services.schedules import sync_screening_appointments
from app.services.wellbeing import cycle_insights, mood_summary

log = logging.getLogger(__name__)
settings = get_settings()


def _notify(db: Session, recipients: list[str], profile_id: str, kind: str, message: str, dedupe_key: str) -> None:
    for recipient in recipients:
        exists = db.scalar(
            select(Notification.id).where(Notification.recipient == recipient, Notification.dedupe_key == dedupe_key)
        )
        if not exists:
            db.add(Notification(recipient=recipient, profile_id=profile_id, kind=kind, message=message, dedupe_key=dedupe_key))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()


def _self_recipient(profile: Profile) -> str:
    return f"user:{profile.owner_user_id}" if profile.owner_user_id else f"child:{profile.id}"


def process_profile(db: Session, profile: Profile, today: date) -> None:
    age = age_on(profile.dob, today)
    minor = age < settings.adult_age
    guardians = [f"user:{g.guardian_user_id}" for g in profile.guardianships] if minor else []
    me = _self_recipient(profile)
    caretakers = guardians + ([me] if profile.owner_user_id else [])
    name = profile.display_name

    sync_screening_appointments(db, profile, today)

    for appt in db.scalars(
        select(Appointment).where(
            Appointment.profile_id == profile.id,
            Appointment.status == "upcoming",
            Appointment.due_on <= today + timedelta(days=7),
        )
    ):
        when = "is overdue" if appt.due_on < today else f"is due on {appt.due_on:%d %b}"
        _notify(db, caretakers, profile.id, "appointment", f"{name}: {appt.title} {when}", f"appt:{appt.id}:{appt.due_on}")

    for v in db.scalars(
        select(Vaccination).where(
            Vaccination.profile_id == profile.id,
            Vaccination.given_on.is_(None),
            Vaccination.done_before_joining.is_(False),
            Vaccination.due_on <= today + timedelta(days=14),
            Vaccination.due_on >= today - timedelta(days=365),
        )
    ):
        _notify(db, caretakers, profile.id, "vaccine", f"{name}: {v.vaccine} (dose {v.dose}) due {v.due_on:%d %b %Y}", f"vax:{v.id}")

    for med in db.scalars(select(Medication).where(Medication.profile_id == profile.id, Medication.end_on == today)):
        _notify(db, caretakers, profile.id, "medication", f"{name}: last day of {med.name} today", f"med_end:{med.id}")

    # Private nudges go only to the person themselves.
    cycles = db.scalars(select(CycleEntry).where(CycleEntry.profile_id == profile.id)).all()
    if len(cycles) >= 2:
        nxt = cycle_insights(list(cycles), age).next_period_on
        if nxt and 0 <= (nxt - today).days <= 2:
            _notify(db, [me], profile.id, "cycle", f"Your period may start around {nxt:%d %b}. Pack your kit!", f"cycle:{nxt}")

    moods = db.scalars(select(MoodEntry).where(MoodEntry.profile_id == profile.id)).all()
    if mood_summary(list(moods), Role.self_).suggestion:
        week = today.isocalendar()
        _notify(
            db, [me], profile.id, "wellbeing",
            "You've had a tough stretch lately. Want to talk to someone? Tele-MANAS 14416 is free, 24x7.",
            f"mood:{week.year}-{week.week}",
        )

    if minor:
        started = set(db.scalars(select(ModuleProgress.module_id).where(ModuleProgress.profile_id == profile.id)))
        for m in unlocked_modules(db, profile):
            if m.id not in started:
                _notify(db, [me], profile.id, "module", f"New to explore: {m.title}", f"module:{m.id}")

    if age == settings.self_login_age and not profile.owner_user_id:
        _notify(
            db, guardians, profile.id, "milestone",
            f"{name} is {settings.self_login_age}! Create a login code so they can have their own private account.",
            "age14",
        )

    if age >= settings.adult_age and add_years(profile.dob, settings.adult_age) > today - timedelta(days=30):
        former_guardians = [f"user:{g.guardian_user_id}" for g in profile.guardianships]
        msg = f"{name} has turned 18. Their records are now theirs; guardian access has ended."
        if not profile.owner_user_id:
            msg += " Generate a login code so they can take over their account."
        _notify(db, former_guardians, profile.id, "milestone", msg, "age18")
        _notify(
            db, [me], profile.id, "milestone",
            "Happy 18th! Your health records are now fully yours. You can choose to share them with family.",
            "age18",
        )


def run_daily(today: date | None = None) -> None:
    today = today or date.today()
    with SessionLocal() as db:
        for profile in db.scalars(select(Profile)).all():
            try:
                process_profile(db, profile, today)
            except Exception as e:
                db.rollback()
                log.exception("Daily job failed for profile %s", profile.id)
                alerts.crash("daily job", e)
        sessions.prune(db)
        reminders.send_digests(db)
