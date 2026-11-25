"""Reminders outside the app: one short daily message by email and/or phone notification, only for people who turned it
on. They never say what the reminder is about: lock screens and inboxes are seen by others."""

import json
import logging
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse

import requests
from pywebpush import WebPushException, webpush
from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Notification, PushSubscription, User
from app.security import create_token
from app.services import mail

log = logging.getLogger(__name__)
settings = get_settings()

# The subscription address comes from the browser and our server calls it, so only real push services are allowed.
_PUSH_HOSTS = ("fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com")
_PUSH_SUFFIXES = (".push.apple.com", ".notify.windows.com", ".push.services.mozilla.com")
SEND_HOURS = range(7, 21)


def push_enabled() -> bool:
    return bool(settings.vapid_private_key and settings.vapid_public_key)


def email_enabled() -> bool:
    return bool(settings.smtp_host) or not settings.is_production


def allowed_endpoint(url: str) -> bool:
    try:
        u = urlparse(url)
        return u.scheme == "https" and u.port in (None, 443) and not u.username and bool(u.hostname) and (
            u.hostname in _PUSH_HOSTS or u.hostname.endswith(_PUSH_SUFFIXES)
        )
    except ValueError:
        return False


def send_push(db: Session, user_id: str, title: str, body: str, url: str = "/app") -> int:
    """Returns how many devices it reached; forgets devices that no longer exist."""
    if not push_enabled():
        return 0
    contact = settings.public_url if settings.public_url.startswith("https://") else "mailto:no-reply@example.com"
    sent = 0
    with requests.Session() as http:
        http.max_redirects = 0  # never follow the push service anywhere else
        for s in db.scalars(select(PushSubscription).where(PushSubscription.user_id == user_id)).all():
            try:
                webpush(
                    {"endpoint": s.endpoint, "keys": {"p256dh": s.p256dh, "auth": s.auth}},
                    json.dumps({"title": title, "body": body, "url": url}),
                    vapid_private_key=settings.vapid_private_key,
                    vapid_claims={"sub": contact},
                    timeout=10,
                    ttl=12 * 3600,
                    requests_session=http,
                )
                sent += 1
            except WebPushException as e:
                if e.response is not None and e.response.status_code in (404, 410):
                    db.delete(s)
                    db.commit()
                else:
                    log.warning("Push failed: %s", e.response.status_code if e.response is not None else type(e).__name__)
            except Exception as e:
                log.warning("Push failed: %s", type(e).__name__)
    return sent


def send_email(user: User, count: int) -> None:
    token = create_token({"sub": user.id, "kind": "unsub"}, 90 * 24 * 60)
    base = settings.public_url.rstrip("/")
    things = "1 new reminder" if count == 1 else f"{count} new reminders"
    mail.send(
        user.email,
        f"You have {things} in Lifelong",
        f"{mail.greeting(user.full_name)}\n\nYou have {things}. Open Lifelong to see {'it' if count == 1 else 'them'}:\n\n{base}/app\n\n"
        f"We leave the details out of emails to keep them private.\n\nStop these emails: {base}/unsubscribe#token={token}",
    )


def send_digests(db: Session, now: datetime | None = None) -> int:
    """Today's message to everyone who wants one and has something new. Safe to run many times a day."""
    now = now or datetime.now(timezone.utc)
    local = now.astimezone(timezone(timedelta(hours=5, minutes=30)))  # India
    if local.hour not in SEND_HOURS:
        return 0
    midnight = local.replace(hour=0, minute=0, second=0, microsecond=0)
    due = or_(User.last_digest_at.is_(None), User.last_digest_at < midnight)
    told = 0
    for user in db.scalars(select(User).where(or_(User.remind_email, User.remind_push), due)).all():
        try:
            since = user.last_digest_at or now - timedelta(days=1)
            count = db.scalar(
                select(func.count(Notification.id)).where(
                    Notification.recipient == f"user:{user.id}", Notification.read.is_(False), Notification.created_at > since
                )
            )
            if not count:
                continue
            # Claim first: two runs at once must not send twice.
            claimed = db.execute(update(User).where(User.id == user.id, due).values(last_digest_at=now).execution_options(synchronize_session=False))
            db.commit()
            if not claimed.rowcount:
                continue
            things = "1 new reminder" if count == 1 else f"{count} new reminders"
            if user.remind_push:
                send_push(db, user.id, "Lifelong", f"You have {things}. Tap to see.")
            if user.remind_email and email_enabled() and (user.email_verified or not settings.verify_emails):
                send_email(user, count)
            told += 1
        except Exception:
            db.rollback()
            log.exception("Reminder failed for user %s", user.id)
    return told
