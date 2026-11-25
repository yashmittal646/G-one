"""Rate limits (in memory: one process) and request size limits."""

import time
from collections import deque

from fastapi import HTTPException, Request, status
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.responses import JSONResponse

from app.config import get_settings

settings = get_settings()
MAX_KEYS = 20_000  # so a flood of made-up keys can't fill the memory

_hits: dict[str, deque[float]] = {}


def client_ip(request: Request) -> str:
    """The visitor's address. X-Forwarded-For can be faked by the visitor, so only the part added by our own
    proxies (counted from the right) is believed."""
    hops = settings.trusted_proxies
    chain = [p.strip() for p in request.headers.get("x-forwarded-for", "").split(",") if p.strip()]
    if hops and len(chain) >= hops:
        return chain[-hops]
    return request.client.host if request.client else "-"


def _recent(key: str, window: float) -> deque[float]:
    if key not in _hits and len(_hits) >= MAX_KEYS:
        for k in sorted(_hits, key=lambda k: _hits[k][-1] if _hits[k] else 0)[: MAX_KEYS // 4]:
            del _hits[k]
    q = _hits.setdefault(key, deque())
    while q and q[0] < time.monotonic() - window:
        q.popleft()
    return q


def check(key: str, limit: int, window: float, message: str) -> None:
    if len(_recent(key, window)) >= limit:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, message)


def record(key: str, window: float = 3600) -> None:
    _recent(key, window).append(time.monotonic())


def hit(key: str, limit: int, window: float, message: str) -> None:
    check(key, limit, window, message)
    record(key, window)


def clear(key: str) -> None:
    _hits.pop(key, None)


WRONG = "Too many attempts. Try again in 15 minutes."


def check_password(user_key: str, ok) -> bool:
    """Run a password check with a cap on wrong guesses, for places that ask for it again while signed in."""
    key = f"pw|{user_key}"
    check(key, 8, 15 * 60, WRONG)
    if ok():
        clear(key)
        return True
    record(key, 15 * 60)
    return False


def ai_use(actor_key: str) -> None:
    """One person can't tie up the AI (or run up a bill)."""
    hit(f"ai|{actor_key}", settings.ai_requests_per_10_min, 600, "That's a lot of questions! Please wait a few minutes.")


class BodyLimit:
    """Refuse oversized requests before they are read into memory or a temp file."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        upload = scope["path"].endswith("/documents")
        limit = (settings.max_upload_mb + 1) * 1024 * 1024 if upload else 1024 * 1024
        message = f"That file is too big (max {settings.max_upload_mb} MB)" if upload else "That's too much text"
        declared = dict(scope["headers"]).get(b"content-length", b"0")
        if not declared.isdigit() or int(declared) > limit:
            return await JSONResponse({"detail": message}, status_code=413)(scope, receive, send)
        seen = 0

        async def counted():
            nonlocal seen
            m = await receive()
            seen += len(m.get("body", b""))
            if seen > limit:
                raise StarletteHTTPException(413, message)
            return m

        await self.app(scope, counted, send)
