"""Turning prescriptions into dose schedules, and checking them against known allergies."""

import re
from datetime import date, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import DoseLog, MedicalRecord, Medication, RecordKind

# Common Indian prescription shorthand -> daily dose times.
_FREQUENCIES: list[tuple[re.Pattern, list[str]]] = [
    (re.compile(r"\b(qid|4\s*x|four times)\b"), ["06:00", "12:00", "18:00", "22:00"]),
    (re.compile(r"\b(tds|tid|3\s*x|thrice|three times)\b"), ["08:00", "14:00", "20:00"]),
    (re.compile(r"\b(bd|bid|2\s*x|twice)\b"), ["08:00", "20:00"]),
    (re.compile(r"\b(hs|night|bedtime)\b"), ["21:00"]),
    (re.compile(r"\b(od|once|daily|1\s*x|morning)\b"), ["08:00"]),
]
_SLOT_TIMES = ["08:00", "14:00", "21:00"]  # for "1-0-1" style (morning-afternoon-night)


_AS_NEEDED = re.compile(r"\b(sos|prn|as needed|when needed|if needed|if required)\b")


def times_from_frequency(frequency: str | None) -> list[str]:
    """Daily dose times. An empty list means 'as needed' (SOS) - no scheduled doses."""
    text = (frequency or "").lower().strip()
    if _AS_NEEDED.search(text):
        return []
    if m := re.search(r"\b([01½])\s*-\s*([01½])\s*-\s*([01½])\b", text):
        times = [t for t, flag in zip(_SLOT_TIMES, m.groups()) if flag != "0"]
        return times or ["08:00"]
    for pattern, times in _FREQUENCIES:
        if pattern.search(text):
            return times
    return ["08:00"]


def is_active(med: Medication, on: date) -> bool:
    """Whether doses are scheduled on this day. Stopping a course moves end_on to yesterday."""
    return med.start_on <= on and (med.end_on is None or on <= med.end_on)


def dose_status(med: Medication, on: date, slot: str, logs: dict, now: datetime) -> str:
    if (med.id, on, slot) in logs:
        return logs[(med.id, on, slot)]
    slot_time = datetime.combine(on, datetime.strptime(slot, "%H:%M").time())
    # Give an hour's grace before calling a dose missed.
    return "missed" if slot_time + timedelta(hours=1) < now else "pending"


def load_logs(db: Session, med_ids: list[str], start: date, end: date) -> dict:
    rows = db.scalars(
        select(DoseLog).where(DoseLog.medication_id.in_(med_ids), DoseLog.scheduled_on.between(start, end))
    )
    return {(r.medication_id, r.scheduled_on, r.slot): r.status for r in rows}


# Allergy -> medicines that commonly cross-react (generic + common Indian brand names).
_ALLERGY_GROUPS = {
    "penicillin": ["penicillin", "amoxicillin", "amoxycillin", "ampicillin", "augmentin", "amoxiclav", "clavam", "cloxacillin", "mox"],
    "cephalosporin": ["cefixime", "cefuroxime", "ceftriaxone", "cefpodoxime", "cefalexin", "cephalexin", "taxim"],
    "sulfa": ["sulfamethoxazole", "cotrimoxazole", "septran", "bactrim", "sulfa"],
    "nsaid": ["ibuprofen", "diclofenac", "aspirin", "naproxen", "mefenamic", "meftal", "combiflam", "brufen", "aceclofenac"],
    "aspirin": ["aspirin", "ecosprin", "disprin"],
    "paracetamol": ["paracetamol", "acetaminophen", "crocin", "dolo", "calpol"],
    "macrolide": ["azithromycin", "erythromycin", "clarithromycin", "azithral", "azee"],
}


def _related_terms(allergy: str) -> set[str]:
    a = allergy.lower()
    related = {word for key, words in _ALLERGY_GROUPS.items() if key in a or any(w in a for w in words) for word in words}
    related |= {w for w in re.findall(r"[a-z]{4,}", a) if w not in {"allergy", "allergic", "drug", "reaction"}}
    return related


def allergy_conflicts(allergies: list[str], texts: list[str]) -> list[str]:
    """Warnings for any medicine in `texts` (names, or free text like a chat message) that matches an allergy."""
    warnings = []
    for allergy in allergies:
        related = _related_terms(allergy)
        for text in texts:
            hits = sorted({w for w in related if re.search(rf"\b{re.escape(w)}", text.lower())})
            if hits:
                label = text if len(text) <= 40 else ", ".join(hits)
                warnings.append(f"'{label}' may conflict with recorded allergy '{allergy}'. Check with the doctor.")
    return warnings


def recorded_allergies(db: Session, profile_id: str) -> list[str]:
    return list(
        db.scalars(
            select(MedicalRecord.title).where(MedicalRecord.profile_id == profile_id, MedicalRecord.kind == RecordKind.allergy)
        )
    )


def allergy_warnings(db: Session, profile_id: str, medicine_names: list[str]) -> list[str]:
    return allergy_conflicts(recorded_allergies(db, profile_id), medicine_names)
