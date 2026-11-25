"""Turn uploaded lab reports / prescriptions into structured data. Results always need human confirmation.

The model only copies text as printed (dates, reference ranges); parsing happens here in code, because small
models misread "20/10/2026" as 2020 or drop half of "11.5 - 15.5" when asked to convert at the same time.
"""

import asyncio
import math
import re
from datetime import date, datetime

from app.ai.providers import Attachment, UnreadableFile, get_provider, pdf_to_text
from app.ai.untrusted import REMOVED, document, entry, flat, grounded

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


HIDDEN = "This PDF contains hidden text. Compare every value with the paper copy."
ORDERS = "This document contains text written to mislead an AI. Compare every value with the paper copy."
MAX_ITEMS = 100


async def _prepare(media_type: str, data: bytes) -> tuple[Attachment, list[str]]:
    """Clean a document before the AI reads it. Returns warnings for the person who will check the result."""
    if media_type != "application/pdf":
        return Attachment(media_type, data), []
    text, hidden = await asyncio.to_thread(pdf_to_text, data)  # in a thread: don't stall everyone else
    text, orders = document(text)
    if not text.strip() and not getattr(get_provider(), "reads_scans", False):
        raise UnreadableFile("no text")  # given nothing to read, models invent a report
    return Attachment(media_type, data, text), [w for w, on in ((HIDDEN, hidden), (ORDERS, orders)) if on]


def _left_out(n: int) -> list[str]:
    return [f"Left out {n} item{'s' if n > 1 else ''} the AI gave that {'are' if n > 1 else 'is'} not in the document."] if n else []


async def extract_labs(media_type: str, data: bytes) -> dict:
    doc, warnings = await _prepare(media_type, data)
    raw = await get_provider().json(LAB_SYSTEM, "Extract all lab results from this report.", LAB_SCHEMA, [doc])
    results, invented, values = [], 0, {}
    found = raw.get("results") or []
    for r in found[:MAX_ITEMS]:
        name, value = entry(str(r.get("test_name") or "")), r.get("value")
        if not name or name == REMOVED or not isinstance(value, (int, float)) or not math.isfinite(value) or abs(value) > 1e9:
            continue
        if (doc.text or "").strip() and not grounded(name, value, doc.text):
            invented += 1
            continue
        low, high = parse_range(r.get("reference_range"))
        results.append({"test_name": name, "value": value, "unit": flat(r.get("unit") or "") or None, "ref_low": low, "ref_high": high})
        values.setdefault(name.lower(), set()).add(value)
    warnings += _left_out(invented)
    if len(found) > MAX_ITEMS:
        warnings.append(f"Only the first {MAX_ITEMS} results were read.")
    if clash := [n for n, v in values.items() if len(v) > 1]:
        warnings.append(f"Different values for the same test ({', '.join(clash[:3])}). Check which is right.")
    report_date = parse_printed_date(raw.get("report_date"))
    return {"report_date": report_date.isoformat() if report_date else None, "results": results, "warnings": warnings}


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
    doc, warnings = await _prepare(media_type, data)
    raw = await get_provider().json(RX_SYSTEM, "Extract this prescription.", RX_SCHEMA, [doc])
    prescribed = parse_printed_date(raw.get("date"))
    meds, invented = [], 0
    for m in (raw.get("medications") or [])[:30]:
        m = normalize_medication(m)
        m["name"] = entry(m["name"])
        if not m["name"] or m["name"] == REMOVED:
            continue
        if (doc.text or "").strip() and not grounded(m["name"], None, doc.text):
            invented += 1
            continue
        if not isinstance(m["days"], int) or not 1 <= m["days"] <= 365:
            m["days"] = None
        meds.append(m)
    return {
        "doctor_name": entry(raw.get("doctor_name") or "") or None,
        "prescribed_on": prescribed.isoformat() if prescribed else None,
        "diagnosis": entry(raw.get("diagnosis") or "") or None,
        "medications": meds,
        "warnings": warnings + _left_out(invented),
    }
