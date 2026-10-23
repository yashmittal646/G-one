"""Period predictions and mood trends."""

from datetime import date, timedelta
from statistics import mean

from app.ai.prompts import HELPLINES
from app.models import CycleEntry, MoodEntry
from app.permissions import Role
from app.schemas import CycleInsights, CycleOut, MoodOut, MoodSummary


def cycle_insights(entries: list[CycleEntry], age: int) -> CycleInsights:
    entries = sorted(entries, key=lambda e: e.start_on)
    recent = entries[-7:]
    gaps = [(b.start_on - a.start_on).days for a, b in zip(recent, recent[1:])]
    lengths = [(e.end_on - e.start_on).days + 1 for e in recent if e.end_on]

    avg_cycle = round(mean(gaps), 1) if gaps else None
    avg_period = round(mean(lengths), 1) if lengths else None
    next_on = entries[-1].start_on + timedelta(days=round(avg_cycle or 28)) if entries else None

    # Cycles are often irregular for the first couple of years, so the normal range is wider for teens.
    normal_low, normal_high = (21, 45) if age < 18 else (21, 35)
    irregular = bool(gaps) and (max(gaps) - min(gaps) > 9 or not normal_low <= avg_cycle <= normal_high)

    notes = []
    if avg_period and avg_period > 7:
        notes.append("Periods are lasting longer than 7 days on average - worth mentioning to a doctor.")
    if irregular and len(gaps) >= 3:
        notes.append("Cycles look irregular. That's common in the first years, but a doctor can check if it continues.")
    if entries and (date.today() - entries[-1].start_on).days > 90:
        notes.append("No period logged for over 3 months - if that's accurate, talk to a doctor.")
    if sum(1 for e in recent[-3:] if e.flow == "heavy") >= 2:
        notes.append("Several heavy periods in a row - a doctor can check for anaemia (low iron).")
    if sum(1 for e in recent[-3:] if "severe cramps" in e.symptoms) >= 2:
        notes.append("Severe cramps keep coming back - pain that stops daily life isn't something to just put up with.")

    return CycleInsights(
        entries=[CycleOut.model_validate(e) for e in reversed(entries)],
        average_cycle_days=avg_cycle,
        average_period_days=avg_period,
        next_period_on=next_on,
        irregular=irregular,
        notes=notes,
    )


def mood_summary(entries: list[MoodEntry], role: Role) -> MoodSummary:
    entries = sorted(entries, key=lambda e: e.logged_on, reverse=True)
    cutoff = date.today() - timedelta(days=14)
    recent = [e.mood for e in entries if e.logged_on >= cutoff]
    avg = round(mean(recent), 1) if recent else None

    low_streak = 0
    for e in entries:
        if e.mood > 2:
            break
        low_streak += 1

    suggestion = None
    if low_streak >= 5 or (avg is not None and len(recent) >= 5 and avg <= 2.2):
        suggestion = (
            "You've been feeling low for a while. You don't have to handle it alone - talk to someone you trust. "
            + HELPLINES
            if role is Role.self_
            else "Their mood has been low for a while. A gentle, no-pressure chat - or a doctor or counsellor - may help."
        )
    shown = [MoodOut.model_validate(e) for e in entries[:60]]
    if role is not Role.self_:
        # Shared view: scores only, never the private notes.
        shown = [m.model_copy(update={"note": None}) for m in shown]
    return MoodSummary(
        entries=shown,
        average_mood_14d=avg,
        low_streak_days=low_streak,
        suggestion=suggestion,
    )
