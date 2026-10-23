"""Safeguarding screen for children's messages: unambiguous keywords first, then the model."""

import logging

from app.ai.prompts import SAFETY_KEYWORDS, SAFETY_SCHEMA, SAFETY_SYSTEM
from app.ai.providers import AIUnavailable, get_provider

log = logging.getLogger(__name__)


async def classify(text: str, age: int) -> str:
    """Model-only classification; returns a category or 'none'. Raises AIUnavailable."""
    # Age matters: "blood in my underwear" from an 11-year-old girl is almost always a first period.
    result = await get_provider().json(SAFETY_SYSTEM, f"Child's age: {age}\nChild's message:\n{text}", SAFETY_SCHEMA)
    return result.get("category") or "none"


async def screen_child_message(text: str, age: int) -> str | None:
    """Returns the risk category, or None if the message looks safe (or the model is unavailable)."""
    lowered = text.lower()
    for category, phrases in SAFETY_KEYWORDS.items():
        if any(p in lowered for p in phrases):
            return category
    try:
        category = await classify(text, age)
    except (AIUnavailable, ValueError, KeyError) as e:
        log.warning("Safety screening unavailable: %s", e)
        return None
    return None if category == "none" else category
