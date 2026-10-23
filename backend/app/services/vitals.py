"""Units and simple normal-range flags for home readings. Screening aids, not diagnoses."""

from app.models import VitalKind

UNITS = {
    VitalKind.blood_pressure: "mmHg",
    VitalKind.heart_rate: "bpm",
    VitalKind.temperature: "°C",
    VitalKind.spo2: "%",
    VitalKind.sugar_fasting: "mg/dL",
    VitalKind.sugar_post_meal: "mg/dL",
    VitalKind.sugar_random: "mg/dL",
    VitalKind.weight: "kg",
}

# Resting heart rate by age (lower age bound, low, high).
_HEART_RATE = [(0, 100, 160), (1, 80, 130), (3, 80, 120), (6, 70, 110), (13, 60, 100)]


def flag(kind: VitalKind, value: float, value2: float | None, age: int) -> str | None:
    """Returns None (normal), 'low', 'elevated', 'high' or 'urgent'."""
    match kind:
        case VitalKind.blood_pressure:
            if age < 13 or value2 is None:
                return None  # children need height-based percentile tables; leave to the paediatrician
            if value >= 180 or value2 >= 120:
                return "urgent"
            if value >= 140 or value2 >= 90:
                return "high"
            if value >= 130 or value2 >= 80:
                return "elevated"
            if value < 90 or value2 < 60:
                return "low"
        case VitalKind.heart_rate:
            _, low, high = next(r for r in reversed(_HEART_RATE) if age >= r[0])
            if value < low:
                return "low"
            if value > high:
                return "high"
        case VitalKind.temperature:
            if value >= 40 or value < 35:
                return "urgent"
            if value >= 38:
                return "high"
        case VitalKind.spo2:
            if value < 92:
                return "urgent"
            if value < 95:
                return "low"
        case VitalKind.sugar_fasting:
            if value < 70:
                return "low"
            if value >= 126:
                return "high"
            if value >= 100:
                return "elevated"
        case VitalKind.sugar_post_meal:
            if value < 70:
                return "low"
            if value >= 200:
                return "high"
            if value >= 140:
                return "elevated"
        case VitalKind.sugar_random:
            if value < 70:
                return "low"
            if value >= 200:
                return "high"
    return None
