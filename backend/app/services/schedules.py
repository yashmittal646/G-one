"""Vaccination schedule (based on IAP, India) and routine check-up rules.

These are sensible defaults for reminders, not medical advice; parents should
confirm the plan with their paediatrician and can edit/skip anything.
"""

import calendar
from dataclasses import dataclass
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Appointment, AppointmentKind, FamilyHistory, Profile, Vaccination
from app.security import add_years, age_on


def vaccine_status(v: Vaccination, today: date) -> str:
    """given | done_before | overdue (more than 30 days late) | due (within 14 days) | upcoming."""
    if v.given_on:
        return "given"
    if v.done_before_joining:
        return "done_before"
    if v.due_on < today - timedelta(days=30):
        return "overdue"
    if v.due_on <= today + timedelta(days=14):
        return "due"
    return "upcoming"


def add_months(d: date, months: int) -> date:
    month = d.month - 1 + months
    year, month = d.year + month // 12, month % 12 + 1
    return date(year, month, min(d.day, calendar.monthrange(year, month)[1]))


@dataclass(frozen=True)
class Due:
    weeks: int = 0
    months: int = 0
    years: int = 0

    def from_(self, dob: date) -> date:
        return add_years(add_months(dob + timedelta(weeks=self.weeks), self.months), self.years)


# (vaccine, dose, due after birth, sex restriction)
IAP_SCHEDULE: list[tuple[str, str, Due, str | None]] = [
    ("BCG", "1", Due(), None),
    ("OPV", "0", Due(), None),
    ("Hepatitis B", "1", Due(), None),
    ("DTwP/DTaP", "1", Due(weeks=6), None),
    ("IPV", "1", Due(weeks=6), None),
    ("Hib", "1", Due(weeks=6), None),
    ("Hepatitis B", "2", Due(weeks=6), None),
    ("Rotavirus", "1", Due(weeks=6), None),
    ("PCV", "1", Due(weeks=6), None),
    ("DTwP/DTaP", "2", Due(weeks=10), None),
    ("IPV", "2", Due(weeks=10), None),
    ("Hib", "2", Due(weeks=10), None),
    ("Hepatitis B", "3", Due(weeks=10), None),
    ("Rotavirus", "2", Due(weeks=10), None),
    ("PCV", "2", Due(weeks=10), None),
    ("DTwP/DTaP", "3", Due(weeks=14), None),
    ("IPV", "3", Due(weeks=14), None),
    ("Hib", "3", Due(weeks=14), None),
    ("Hepatitis B", "4", Due(weeks=14), None),
    ("Rotavirus", "3", Due(weeks=14), None),
    ("PCV", "3", Due(weeks=14), None),
    ("Influenza", "1", Due(months=6), None),
    ("Influenza", "2", Due(months=7), None),
    ("Typhoid Conjugate", "1", Due(months=9), None),
    ("MMR", "1", Due(months=9), None),
    ("Hepatitis A", "1", Due(months=12), None),
    ("MMR", "2", Due(months=15), None),
    ("Varicella", "1", Due(months=15), None),
    ("PCV", "Booster", Due(months=15), None),
    ("DTwP/DTaP", "Booster 1", Due(months=16), None),
    ("IPV", "Booster 1", Due(months=16), None),
    ("Hib", "Booster 1", Due(months=16), None),
    ("Hepatitis A", "2", Due(months=18), None),
    ("Varicella", "2", Due(months=18), None),
    ("DTwP/DTaP", "Booster 2", Due(years=4), None),
    ("IPV", "Booster 2", Due(years=4), None),
    ("MMR", "3", Due(years=4), None),
    ("HPV", "1", Due(years=9), None),
    ("HPV", "2", Due(years=9, months=6), None),
    ("Tdap", "1", Due(years=10), None),
]


@dataclass(frozen=True)
class ScreeningRule:
    key: str
    title: str
    kind: AppointmentKind
    min_age: int
    max_age: int
    every_months: int
    sex: str | None = None
    # Family history that brings screening forward: ((condition, earlier_min_age), ...)
    earlier_if: tuple[tuple[str, int], ...] = ()

    def start_age(self, family_conditions: set[str]) -> tuple[int, str | None]:
        """Effective starting age, and the condition that lowered it (if any)."""
        best, reason = self.min_age, None
        for condition, age in self.earlier_if:
            if condition in family_conditions and age < best:
                best, reason = age, condition
        return best, reason


FAMILY_CONDITIONS = {
    "diabetes", "heart_disease", "high_bp", "high_cholesterol", "stroke", "breast_cancer", "ovarian_cancer",
    "colon_cancer", "prostate_cancer", "thyroid", "osteoporosis", "asthma", "allergies", "kidney_disease",
    "mental_health", "glaucoma", "other",
}


SCREENING_RULES: list[ScreeningRule] = [
    ScreeningRule("well_child_infant", "Well-baby check-up", AppointmentKind.checkup, 0, 1, 3),
    ScreeningRule("well_child", "Annual paediatric check-up", AppointmentKind.checkup, 2, 17, 12),
    ScreeningRule("dental_child", "Dental check-up", AppointmentKind.dental, 2, 17, 6),
    ScreeningRule("eye_child", "Eye test", AppointmentKind.eye, 3, 17, 12),
    ScreeningRule("adult_physical", "Annual full-body check-up", AppointmentKind.checkup, 18, 120, 12),
    ScreeningRule("dental_adult", "Dental check-up", AppointmentKind.dental, 18, 120, 12),
    ScreeningRule("bp", "Blood pressure check", AppointmentKind.test, 18, 120, 12, earlier_if=(("high_bp", 13), ("kidney_disease", 13))),
    ScreeningRule("cbc", "Complete blood count (CBC)", AppointmentKind.test, 18, 120, 12),
    ScreeningRule("blood_sugar", "Fasting blood sugar / HbA1c", AppointmentKind.test, 30, 120, 12, earlier_if=(("diabetes", 20),)),
    ScreeningRule("lipids", "Lipid profile", AppointmentKind.test, 20, 120, 24, earlier_if=(("high_cholesterol", 10), ("heart_disease", 10), ("stroke", 18))),
    ScreeningRule("thyroid", "Thyroid (TSH)", AppointmentKind.test, 30, 120, 24, earlier_if=(("thyroid", 18),)),
    ScreeningRule("vit_d_b12", "Vitamin D & B12", AppointmentKind.test, 30, 120, 24),
    ScreeningRule("eye_adult", "Eye check-up", AppointmentKind.eye, 40, 120, 24, earlier_if=(("glaucoma", 30),)),
    ScreeningRule("pap", "Pap smear / cervical screening", AppointmentKind.test, 21, 65, 36, "female"),
    ScreeningRule("mammogram", "Mammogram", AppointmentKind.test, 40, 120, 24, "female", (("breast_cancer", 30), ("ovarian_cancer", 30))),
    ScreeningRule("bone_density", "Bone density (DEXA)", AppointmentKind.test, 50, 120, 24, "female", (("osteoporosis", 45),)),
    ScreeningRule("psa", "Prostate check (PSA)", AppointmentKind.test, 50, 120, 24, "male", (("prostate_cancer", 40),)),
    ScreeningRule("colon", "Colorectal cancer screening", AppointmentKind.test, 45, 75, 60, earlier_if=(("colon_cancer", 40),)),
]


def seed_vaccinations(db: Session, profile: Profile, up_to_date_before: date | None = None) -> int:
    """Load the IAP schedule. Doses due before `up_to_date_before` are marked done (date unknown)."""
    existing = {(v.vaccine, v.dose) for v in db.scalars(select(Vaccination).where(Vaccination.profile_id == profile.id))}
    added = 0
    for vaccine, dose, due, sex in IAP_SCHEDULE:
        if (vaccine, dose) in existing or (sex and sex != profile.sex):
            continue
        due_on = due.from_(profile.dob)
        done = up_to_date_before is not None and due_on < up_to_date_before
        db.add(Vaccination(profile_id=profile.id, vaccine=vaccine, dose=dose, due_on=due_on, done_before_joining=done))
        added += 1
    db.commit()
    return added


def sync_screening_appointments(db: Session, profile: Profile, today: date | None = None) -> int:
    """Ensure exactly one upcoming appointment exists for every rule that applies at the current age."""
    today = today or date.today()
    age = age_on(profile.dob, today)
    family = set(db.scalars(select(FamilyHistory.condition).where(FamilyHistory.profile_id == profile.id)))
    upcoming = {
        a.rule_key
        for a in db.scalars(
            select(Appointment).where(Appointment.profile_id == profile.id, Appointment.status == "upcoming")
        )
        if a.rule_key
    }
    added = 0
    for rule in SCREENING_RULES:
        start_age, reason = rule.start_age(family)
        if not (start_age <= age <= rule.max_age) or (rule.sex and rule.sex != profile.sex) or rule.key in upcoming:
            continue
        last_done = db.scalar(
            select(Appointment.due_on)
            .where(Appointment.profile_id == profile.id, Appointment.rule_key == rule.key, Appointment.status == "done")
            .order_by(Appointment.due_on.desc())
        )
        due = add_months(last_done, rule.every_months) if last_done else today + timedelta(days=14)
        db.add(
            Appointment(
                profile_id=profile.id,
                kind=rule.kind,
                title=rule.title,
                due_on=max(due, today),
                recurrence_months=rule.every_months,
                rule_key=rule.key,
                notes=f"Recommended earlier because of family history of {reason.replace('_', ' ')}"
                if reason and age < rule.min_age
                else None,
            )
        )
        added += 1
    db.commit()
    return added
