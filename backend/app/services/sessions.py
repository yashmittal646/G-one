"""Signed-in devices. A token names its session, so each device can be signed out on its own."""

import re
from datetime import datetime, timedelta, timezone

from fastapi import Request
from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import User, UserSession
from app.schemas import TokenOut
from app.security import create_token

settings = get_settings()


def device_name(user_agent: str) -> str:
    """"Chrome on Windows": enough to recognise, nothing to track."""
    browser = next((n for n, p in (("Edge", "Edg/"), ("Opera", "OPR/"), ("Samsung Internet", "SamsungBrowser"), ("Firefox", "Firefox/|FxiOS"),
                                   ("Chrome", "Chrome/|CriOS"), ("Safari", "Safari/")) if re.search(p, user_agent)), "A browser")
    system = next((n for n, p in (("iPhone", "iPhone"), ("iPad", "iPad"), ("Android", "Android"), ("Windows", "Windows"), ("Mac", "Mac OS"),
                                  ("Linux", "Linux")) if p in user_agent), "an unknown device")
    return f"{browser} on {system}"


def start(db: Session, user: User, request: Request) -> TokenOut:
    s = UserSession(user_id=user.id, device=device_name(request.headers.get("user-agent", "")))
    db.add(s)
    db.commit()
    return token(user, s.id)


def token(user: User, session_id: str | None) -> TokenOut:
    claims = {"sub": user.id, "kind": "user", "v": user.token_version, "sid": session_id}
    return TokenOut(access_token=create_token(claims, settings.access_token_minutes))


def end_all(db: Session, user: User, keep: str | None = None) -> None:
    user.token_version += 1
    db.execute(delete(UserSession).where(UserSession.user_id == user.id, UserSession.id != (keep or "")))


def prune(db: Session) -> None:
    old = datetime.now(timezone.utc) - timedelta(minutes=settings.access_token_minutes + 24 * 60)
    db.execute(delete(UserSession).where(UserSession.last_seen < old))
    db.commit()
