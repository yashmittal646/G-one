"""Reminder settings, signed-in devices, two-step login, changing email, guardian invitations, and help requests."""

import secrets
from datetime import datetime, timezone
from typing import Annotated

import jwt
from fastapi import APIRouter, BackgroundTasks, Header, HTTPException, Request, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app import limits
from app.config import get_settings
from app.deps import DB, CurrentActor, CurrentUserId
from app.limits import client_ip
from app.models import GuardianInvite, Guardianship, Profile, PushSubscription, SupportMessage, User, UserSession
from app.permissions import is_guardian, is_minor
from app.schemas import (
    ChangeEmailIn,
    InviteOut,
    PushSubscriptionIn,
    PushUnsubscribeIn,
    RecoveryCodesOut,
    ReminderPrefsIn,
    ReminderPrefsOut,
    SessionOut,
    SupportIn,
    TwoStepCodeIn,
    TwoStepOffIn,
    TwoStepStartIn,
    TwoStepStartOut,
    VerifyEmailIn,
)
from app.security import create_token, decode_token, verify_secret
from app.services import mail, reminders, twostep
from app.services.jobs import run_daily

router = APIRouter(tags=["account"])
settings = get_settings()


def _check_password(user: User, password: str) -> None:
    if not limits.check_password(user.id, lambda: verify_secret(password, user.password_hash)):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Password is wrong")


# ---------------------------------------------------------------- reminders


def _prefs(db, user: User) -> ReminderPrefsOut:
    return ReminderPrefsOut(
        email=user.remind_email,
        push=user.remind_push,
        email_available=reminders.email_enabled(),
        push_key=settings.vapid_public_key if reminders.push_enabled() else None,
        push_devices=db.scalar(select(func.count(PushSubscription.id)).where(PushSubscription.user_id == user.id)),
    )


@router.get("/reminders", response_model=ReminderPrefsOut)
def get_reminders(db: DB, user_id: CurrentUserId):
    return _prefs(db, db.get(User, user_id))


@router.put("/reminders", response_model=ReminderPrefsOut)
def set_reminders(body: ReminderPrefsIn, db: DB, user_id: CurrentUserId):
    user = db.get(User, user_id)
    user.remind_email = body.email
    db.commit()
    return _prefs(db, user)


@router.post("/reminders/push", response_model=ReminderPrefsOut, status_code=201)
def add_push_device(body: PushSubscriptionIn, db: DB, user_id: CurrentUserId):
    """The browser on this device agreed to show notifications."""
    if not reminders.push_enabled() or not reminders.allowed_endpoint(body.endpoint):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Notifications aren't available in this browser")
    user = db.get(User, user_id)
    sub = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == body.endpoint))
    if sub is None:
        count = db.scalar(select(func.count(PushSubscription.id)).where(PushSubscription.user_id == user_id))
        if count >= 10:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Too many devices. Turn notifications off on one first.")
        sub = PushSubscription(endpoint=body.endpoint)
        db.add(sub)
    sub.user_id, sub.p256dh, sub.auth = user_id, body.p256dh, body.auth  # a shared device now belongs to this account
    user.remind_push = True
    db.commit()
    return _prefs(db, user)


@router.post("/reminders/push/remove", response_model=ReminderPrefsOut)
def remove_push_device(body: PushUnsubscribeIn, db: DB, user_id: CurrentUserId):
    user = db.get(User, user_id)
    sub = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == body.endpoint, PushSubscription.user_id == user_id))
    if sub:
        db.delete(sub)
        db.flush()
    user.remind_push = bool(db.scalar(select(func.count(PushSubscription.id)).where(PushSubscription.user_id == user_id)))
    db.commit()
    return _prefs(db, user)


@router.post("/reminders/test")
def send_test(db: DB, user_id: CurrentUserId):
    limits.hit(f"remind-test|{user_id}", 5, 3600, "That's enough tests for now. Please wait a while.")
    return {"sent": reminders.send_push(db, user_id, "Lifelong", "Notifications are working.")}


@router.post("/reminders/unsubscribe")
def unsubscribe(body: VerifyEmailIn, db: DB):
    """The link at the bottom of a reminder email: works without logging in."""
    try:
        claims = decode_token(body.token)
    except jwt.PyJWTError:
        claims = {}
    user = db.get(User, claims.get("sub")) if claims.get("kind") == "unsub" else None
    if user is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This link has expired. You can turn emails off in Settings.")
    user.remind_email = False
    db.commit()
    return {"ok": True}


@router.post("/internal/run-daily", status_code=202)
def run_daily_now(background: BackgroundTasks, x_cron_secret: Annotated[str, Header()] = ""):
    """For a free scheduler to call when the host puts the site to sleep. Safe to call often."""
    if not settings.cron_secret or not secrets.compare_digest(x_cron_secret.encode(), settings.cron_secret.encode()):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not allowed")
    limits.hit("cron", 12, 3600, "Already running")
    background.add_task(run_daily)
    return {"ok": True}


# ---------------------------------------------------------------- devices


@router.get("/auth/sessions", response_model=list[SessionOut])
def list_sessions(db: DB, actor: CurrentActor, user_id: CurrentUserId):
    rows = db.scalars(select(UserSession).where(UserSession.user_id == user_id).order_by(UserSession.last_seen.desc()))
    return [SessionOut(id=s.id, device=s.device, since=s.created_at, last_seen=s.last_seen, current=s.id == actor.session_id) for s in rows]


@router.delete("/auth/sessions/{session_id}", status_code=204)
def end_session(session_id: str, db: DB, user_id: CurrentUserId):
    s = db.get(UserSession, session_id)
    if s is None or s.user_id != user_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found")
    db.delete(s)
    db.commit()


@router.post("/auth/logout", status_code=204)
def logout(db: DB, actor: CurrentActor):
    """Ends this device's session on the server too, so a copied token is useless."""
    s = db.get(UserSession, actor.session_id) if actor.kind == "user" and actor.session_id else None
    if s:
        db.delete(s)
        db.commit()


# ---------------------------------------------------------------- two-step login


@router.post("/auth/two-step/start", response_model=TwoStepStartOut)
def two_step_start(body: TwoStepStartIn, db: DB, user_id: CurrentUserId):
    user = db.get(User, user_id)
    _check_password(user, body.password)
    if user.totp_enabled:
        raise HTTPException(status.HTTP_409_CONFLICT, "Two-step login is already on")
    secret, uri = twostep.new_secret(user)
    db.commit()
    return TwoStepStartOut(secret=secret, uri=uri)


@router.post("/auth/two-step/enable", response_model=RecoveryCodesOut)
def two_step_enable(body: TwoStepCodeIn, db: DB, user_id: CurrentUserId):
    user = db.get(User, user_id)
    if user.totp_enabled or not user.totp_secret:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Start again from Settings")
    if not limits.check_password(f"two-step|{user_id}", lambda: twostep.check_totp(user, body.code.strip().replace(" ", ""))):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "That code isn't right. Check the time on your phone and try the newest code.")
    user.totp_enabled = True
    codes = twostep.new_recovery_codes(user)
    db.commit()
    return RecoveryCodesOut(codes=codes)


@router.post("/auth/two-step/disable", status_code=204)
def two_step_disable(body: TwoStepOffIn, db: DB, user_id: CurrentUserId):
    user = db.get(User, user_id)
    _check_password(user, body.password)
    if user.totp_enabled and not limits.check_password(f"two-step|{user_id}", lambda: twostep.check(user, body.code)):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "That code isn't right")
    twostep.turn_off(user)
    db.commit()


# ---------------------------------------------------------------- change email


@router.post("/auth/change-email")
def change_email(body: ChangeEmailIn, background: BackgroundTasks, db: DB, user_id: CurrentUserId):
    """With email set up, nothing changes until the link sent to the new address is opened."""
    user = db.get(User, user_id)
    _check_password(user, body.password)
    new = body.new_email.lower()
    if new == user.email:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "That's already your email")
    limits.hit(f"change-email|{user_id}", 5, 3600, "Too many tries. Please wait an hour.")
    if db.scalar(select(User.id).where(User.email == new)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Another account uses that email")
    if not settings.verify_emails:
        user.email, user.reset_token_hash, user.reset_expires = new, None, None
        db.commit()
        return {"changed": True}
    token = create_token({"sub": user.id, "kind": "email", "from": user.email, "to": new, "v": user.token_version}, 24 * 60)
    link = f"{settings.public_url.rstrip('/')}/verify-email#token={token}"
    hello = mail.greeting(user.full_name)
    background.add_task(mail.send, new, "Confirm your new email for Lifelong",
                        f"{hello}\n\nOpen this link within a day to use this email for Lifelong:\n\n{link}\n\nIf it wasn't you, ignore this email.")
    background.add_task(mail.send, user.email, "Your Lifelong email is being changed",
                        f"{hello}\n\nSomeone signed in to your account asked to change its email address. If it wasn't you, change your "
                        "password now: that cancels the change and signs out every device.")
    return {"changed": False}


# ---------------------------------------------------------------- guardian invitations


@router.get("/invites", response_model=list[InviteOut])
def my_invites(db: DB, user_id: CurrentUserId):
    rows = db.scalars(select(GuardianInvite).where(GuardianInvite.user_id == user_id).order_by(GuardianInvite.created_at))
    return [
        InviteOut(id=i.id, child=i.profile.display_name, relation=i.relation, invited_by=i.inviter.full_name)
        for i in rows
        if is_guardian(db, i.invited_by, i.profile) and is_minor(i.profile)
    ]


def _my_invite(db, invite_id: str, user_id: str) -> GuardianInvite:
    invite = db.get(GuardianInvite, invite_id)
    if invite is None or invite.user_id != user_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This invitation was withdrawn")
    return invite


@router.post("/invites/{invite_id}/accept", status_code=204)
def accept_invite(invite_id: str, db: DB, user_id: CurrentUserId):
    invite = _my_invite(db, invite_id, user_id)
    valid = is_guardian(db, invite.invited_by, invite.profile) and is_minor(invite.profile)
    own = db.scalar(select(Profile).where(Profile.owner_user_id == user_id))
    if own and is_minor(own):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Only adults can be guardians")
    if valid and not is_guardian(db, user_id, invite.profile):
        db.add(Guardianship(guardian_user_id=user_id, profile_id=invite.profile_id, relation=invite.relation, consented_at=datetime.now(timezone.utc)))
    db.delete(invite)
    try:
        db.commit()
    except IntegrityError:  # tapped twice
        db.rollback()
    if not valid:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This invitation is no longer valid")


@router.post("/invites/{invite_id}/decline", status_code=204)
def decline_invite(invite_id: str, db: DB, user_id: CurrentUserId):
    db.delete(_my_invite(db, invite_id, user_id))
    db.commit()


# ---------------------------------------------------------------- help


@router.post("/support", status_code=201)
def contact_support(body: SupportIn, request: Request, background: BackgroundTasks, db: DB):
    limits.hit(f"support|{client_ip(request)}", 3, 3600, "You've sent a few messages already. Please try again in an hour.")
    limits.hit("support", 60, 3600, "We're getting a lot of messages. Please try again later.")
    db.add(SupportMessage(email=body.email.lower(), topic=body.topic, message=body.message))
    db.commit()
    if settings.contact_email:
        background.add_task(mail.send, settings.contact_email, f"Lifelong help request: {body.topic}", f"From: {body.email}\n\n{body.message}")
    return {"ok": True}
