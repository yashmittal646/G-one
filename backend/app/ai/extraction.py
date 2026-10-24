"""Turn uploaded lab reports / prescriptions into structured data. Results always need human confirmation.

The model only copies text as printed (dates, reference ranges); parsing happens here in code, because small
models misread "20/10/2026" as 2020 or drop half of "11.5 - 15.5" when asked to convert at the same time.
"""

import re
from datetime import date, datetime

from app.ai.providers import Attachment, get_provider

LAB_SYSTEM = """You read medical lab reports. Copy every numeric test result exactly as printed.
- test_name, value and unit exactly as on the report.
- reference_range: the reference/normal range text exactly as printed (e.g. "11.5 - 15.5", "< 200"), or null.
- report_date: the report/collection date exactly as printed (e.g. "12/09/2026"), or null.
Skip headings, patient details and remarks."""

LAB_SCHEMA = {
    "type": "object",
    "properties": {
        "report_date": {"type": ["string", "null"]},
        "results": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "test_name": {"type": "string"},
                    "value": {"type": "number"},
                    "unit": {"type": ["string", "null"]},
                    "reference_range": {"type": ["string", "null"]},
                },
                "required": ["test_name", "value", "unit", "reference_range"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["report_date", "results"],
    "additionalProperties": False,
}

RX_SYSTEM = """You read doctors' prescriptions (Indian format, may be handwritten). Copy what is legible, exactly as
written; use null for anything you cannot read confidently. Never guess medicine names.
- date: exactly as written (e.g. "20/10/2026").
- frequency: exactly as written, e.g. "1-0-1", "BD", "TDS", "SOS".
- days: number of days if written (e.g. "x 5 days" -> 5), else null."""

RX_SCHEMA = {
    "type": "object",
    "properties": {
        "doctor_name": {"type": ["string", "null"]},
        "date": {"type": ["string", "null"]},
        "diagnosis": {"type": ["string", "null"]},
        "medications": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "name": {"type": "string"},
                    "dose": {"type": ["string", "null"]},
                    "frequency": {"type": ["string", "null"]},
                    "days": {"type": ["integer", "null"]},
                },
                "required": ["name", "dose", "frequency", "days"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["doctor_name", "date", "diagnosis", "medications"],
    "additionalProperties": False,
}

_NUM = r"(\d+(?:\.\d+)?)"


def parse_range(text: str | None) -> tuple[float | None, float | None]:
    """'11.5 - 15.5' -> (11.5, 15.5); '< 200' / 'up to 200' -> (None, 200); '> 40' -> (40, None)."""
    if not text:
        return None, None
    t = text.lower().replace(",", "").replace("–", "-").replace("—", "-")
    if m := re.search(rf"{_NUM}\s*(?:-|to)\s*{_NUM}", t):
        return float(m[1]), float(m[2])
    if m := re.search(rf"(?:<|≤|upto|up to|less than|below)\s*=?\s*{_NUM}", t):
        return None, float(m[1])
    if m := re.search(rf"(?:>|≥|more than|above)\s*=?\s*{_NUM}", t):
        return float(m[1]), None
    return None, None


_DATE_FORMATS = ["%d/%m/%Y", "%d-%m-%Y", "%d.%m.%Y", "%Y-%m-%d", "%d %b %Y", "%d-%b-%Y", "%d %B %Y", "%d/%m/%y", "%d-%m-%y"]


def parse_printed_date(text: str | None) -> date | None:
    """Indian reports are day-first. Rejects implausible dates (future, or before 1950)."""
    if not text:
        return None
    t = re.sub(r"\s+", " ", text.strip().rstrip("."))
    for fmt in _DATE_FORMATS:
        try:
            d = datetime.strptime(t, fmt).date()
        except ValueError:
            continue
        return d if date(1950, 1, 1) <= d <= date.today() else None
    return None


async def extract_labs(media_type: str, data: bytes) -> dict:
    raw = await get_provider().json(
        LAB_SYSTEM, "Extract all lab results from this report.", LAB_SCHEMA, [Attachment(media_type, data)]
    )
    results = []
    for r in raw.get("results", []):
        low, high = parse_range(r.get("reference_range"))
        results.append({"test_name": r["test_name"].strip(), "value": r["value"], "unit": r.get("unit"),
                        "ref_low": low, "ref_high": high})
    report_date = parse_printed_date(raw.get("report_date"))
    return {"report_date": report_date.isoformat() if report_date else None, "results": results}


_FREQ = re.compile(
    r"^\s*([01½]\s*-\s*[01½]\s*-\s*[01½]|od|bd|bid|tds|tid|qid|hs|sos|prn|once|twice|thrice|daily|at night|as needed)\b",
    re.I,
)
_DAYS = re.compile(r"(?:x|for|×)\s*(\d{1,3})\s*(?:days?|d)\b", re.I)
_STRENGTH = re.compile(r"\s+(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu)(?:\s*/\s*\d*\s*ml)?)\s*$", re.I)


def normalize_medication(m: dict) -> dict:
    """Small models put prescription parts in the wrong columns ("1-0-0" as dose, "x 5 days" as frequency).
    Re-sort the pieces by their shape: the dose schedule is built from `frequency`, so it must be right."""
    name = (m.get("name") or "").strip()
    dose = (m.get("dose") or "").strip()
    freq = (m.get("frequency") or "").strip()
    days = m.get("days")

    if _FREQ.match(dose) and not _FREQ.match(freq):
        dose, freq = "", f"{dose} {freq}".strip()
    for field in (freq, dose):
        if days is None and (d := _DAYS.search(field)):
            days = int(d[1])
    freq = _DAYS.sub("", freq).strip(" ,;-")
    dose = _DAYS.sub("", dose).strip(" ,;-")
    if not dose and (s := _STRENGTH.search(name)):
        dose, name = s[1], name[: s.start()].strip()
    return {"name": name, "dose": dose or None, "frequency": freq or None, "days": days}


async def extract_prescription(media_type: str, data: bytes) -> dict:
    raw = await get_provider().json(RX_SYSTEM, "Extract this prescription.", RX_SCHEMA, [Attachment(media_type, data)])
    prescribed = parse_printed_date(raw.get("date"))
    return {
        "doctor_name": raw.get("doctor_name"),
        "prescribed_on": prescribed.isoformat() if prescribed else None,
        "diagnosis": raw.get("diagnosis"),
        "medications": [normalize_medication(m) for m in raw.get("medications", []) if (m.get("name") or "").strip()],
    }
