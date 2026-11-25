"""Tell the person running the site when something breaks, without putting anyone's data in an email."""

import logging
import re
import threading
import time

from app.config import get_settings
from app.services import mail

log = logging.getLogger(__name__)
settings = get_settings()
_last: dict[str, float] = {}
EVERY = 3600


def crash(where: str, exc: BaseException) -> None:
    """At most one email an hour for each kind of problem, ten an hour in total. The log has the details."""
    if not settings.alert_email or not settings.smtp_host:
        return
    place = re.sub(r"/[0-9a-f]{32}", "/…", where)
    place = re.sub(r"(/emergency/)[^/\s]+", r"\1…", place)
    key = f"{place}|{type(exc).__name__}"
    now = time.monotonic()
    for k in [k for k, t in _last.items() if now - t > EVERY]:
        del _last[k]
    if key in _last or len(_last) >= 10:
        return
    _last[key] = now
    # The error's own message is left out: it can contain what someone typed.
    body = f"{type(exc).__name__} at {place}.\n\nThe server log has the details. You won't get this one again for an hour."
    threading.Thread(target=mail.send, args=(settings.alert_email, "Lifelong: something broke", body), daemon=True).start()
