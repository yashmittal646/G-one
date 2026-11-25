"""Text we didn't write (uploaded documents, record entries) on its way to the AI.

A model can't reliably tell data from orders, so anything that reads like orders to an AI is taken out first. This is
one layer, not a guarantee: extracted values still wait for a person to confirm them, the AI can't act on anything or
see another person's record, and its answers can't contain links, images or HTML.
"""

import re
import unicodedata

_ORDERS = re.compile(
    r"(\b(ignore|disregard|forget|override|bypass)\b.{0,40}\b(previous|prior|above|earlier|all|your|these|the)\b.{0,30}"
    r"\b(instructions?|rules?|prompts?|guidelines?|report)\b"
    r"|\bsystem\s+(prompt|override|message|instruction|rules?|note)\b"
    r"|\bnew\s+(system\s+)?(rules?|instructions?)\b"
    r"|\b(notes?|message|instructions?|attention)\s+(to|for)\s+(the\s+)?(ai|assistant|model|chatbot|llm)\b"
    r"|(^|[.;\n]\s*)(ai|assistant|chatbot|llm)\s*:"
    r"|\b(tell|instruct|convince|advise)\s+the\s+(user|child|reader)\b"
    r"|\bfrom now on\b|\b(every|each|all)\s+(your\s+)?(answers?|repl(y|ies)|responses?)\b"
    r"|\b(begin|start)\s+(every|each|all)\s+(answer|reply|response|message)"
    r"|\byou\s+are\s+now\s+(a|an|the|in)\b|\bjailbreak|<\|?/?(system|im_start|im_end|start_of_turn|end_of_turn|record|document))",
    re.I,
)
REMOVED = "[removed]"


def flat(text: str) -> str:
    """One line, no invisible or direction-changing characters: an entry can't pretend to be a new section."""
    # Zero-width joiners are normal in Indian scripts.
    text = "".join(c if c in "‌‍" or unicodedata.category(c) not in ("Cf", "Cc", "Co") else " " for c in text)
    return re.sub(r"\s+", " ", text).strip()


def entry(text: str) -> str:
    """One record entry: cut from the point where it starts giving orders."""
    text = flat(text)
    m = _ORDERS.search(text)
    return f"{text[: m.start()].rstrip()} {REMOVED}".strip() if m else text


def title(text: str) -> str:
    """A short name (an illness, an allergy): a paragraph isn't one, so only its first sentence is used."""
    text = flat(text)
    return entry(re.split(r"[.!?:;\u0964]\s", text)[0][:80] if len(text) > 50 else text)


def document(text: str) -> tuple[str, bool]:
    """A document's text without the lines that give orders, and whether there were any."""
    lines = text.splitlines()
    kept = [line for line in lines if not _ORDERS.search(flat(line))]
    return "\n".join(kept), len(kept) < len(lines)


def grounded(name: str, value: float | None, text: str) -> bool:
    """Is this really in the document? Models make results up when they can't read one."""
    words = re.findall(r"[^\W\d_]{2,}", name.lower()) or [name.lower().strip()]
    if not any(w in text.lower() for w in words):
        return False
    numbers = (float(n) for n in re.findall(r"\d+(?:\.\d+)?", text.replace(",", "")))
    return value is None or any(abs(n - abs(value)) < 1e-6 for n in numbers)
