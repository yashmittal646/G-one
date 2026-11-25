import secrets
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import APIRouter, BackgroundTasks, HTTPException, Request, status
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from app import limits
from app.config import get_settings
from app.database import SessionLocal
from app.deps import DB, CurrentActor, CurrentUserId
from app.limits import client_ip
from app.models import AccessGrant, Conversation, Guardianship, Notification, Profile, User
from app.schemas import ChangePasswordIn, ClaimAccountIn, DeleteAccountIn, ForgotPasswordIn, LoginIn, MeOut, MeUpdate, OwnProfileIn, ResetPasswordIn, SignupIn, TokenOut, VerifyEmailIn
from app.permissions import is_minor
from app.security import age_on, create_token, decode_token, hash_secret, token_hash, verify_secret, waste_time
from app.services import mail, sessions, twostep
from app.services.erase import erase_private_data, erase_profile
from app.services.schedules import sync_screening_appointments

router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()

MAX_FAILURES, WINDOW_SECONDS = 5, 15 * 60


def _throttle_key(request: Request, email: str) -> str:
    return f"{email.lower()}|{client_ip(request)}"


def _send_verification(user: User, background: BackgroundTasks) -> None:
    if not settings.verify_emails or user.email_verified:
        return
    token = create_token({"sub": user.id, "kind": "verify", "email": user.email}, 3 * 24 * 60)
    link = f"{settings.public_url.rstrip('/')}/verify-email#token={token}"
    background.add_task(mail.send, user.email, "Confirm your email for Lifelong",
                        f"{mail.greeting(user.full_name)}\n\nOpen this link to confirm this is your email:\n\n{link}\n\n"
                        "If you didn't create a Lifelong account, ignore this email.")


TERMS_VERSION = "2026-11"  # change when the terms or privacy policy change


def _accepted_terms() -> dict:
    return {"terms_version": TERMS_VERSION, "terms_accepted_at": datetime.now(timezone.utc)}


def _second_step(user: User, code: str | None, *keys: str) -> None:
    """428 asks the app for the code; only reached once the password (or reset link) was right."""
    if not user.totp_enabled:
        return
    if not code:
        raise HTTPException(status.HTTP_428_PRECONDITION_REQUIRED, "Enter the code from your authenticator app")
    if not twostep.check(user, code):
        for key in keys:
            limits.record(key)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "That code isn't right. Try the newest one.")


@router.post("/signup", response_model=TokenOut, status_code=201)
def signup(body: SignupIn, request: Request, background: BackgroundTasks, db: DB):
    # So nobody can script thousands of accounts.
    limits.hit(f"signup|{client_ip(request)}", settings.signups_per_hour, 3600, "Too many new accounts from this network. Please try again later.")
    if db.scalar(select(User).where(User.email == body.email.lower())):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already registered")
    user = User(email=body.email.lower(), password_hash=hash_secret(body.password), full_name=body.full_name, **_accepted_terms())
    db.add(user)
    db.flush()
    if body.dob and body.sex:
        if age_on(body.dob) < settings.adult_age:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Under-18s get an account from their guardian")
        profile = Profile(display_name=body.full_name, dob=body.dob, sex=body.sex, owner_user_id=user.id)
        db.add(profile)
        db.commit()
        sync_screening_appointments(db, profile)
    db.commit()
    _send_verification(user, background)
    return sessions.start(db, user, request)


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, request: Request, db: DB):
    key = f"login|{_throttle_key(request, body.email)}"
    # Addresses change easily, so also cap guesses against one account from anywhere.
    account = f"login-account|{body.email.lower()}"
    limits.check(key, MAX_FAILURES, WINDOW_SECONDS, limits.WRONG)
    limits.check(account, 4 * MAX_FAILURES, WINDOW_SECONDS, limits.WRONG)
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if user is None:
        waste_time(body.password)
    if user is None or not verify_secret(body.password, user.password_hash):
        limits.record(key)
        limits.record(account)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Wrong email or password")
    _second_step(user, body.code, key, account)
    limits.clear(key)
    limits.clear(account)
    return sessions.start(db, user, request)


# ---------------------------------------------------------------- confirm email


def _finish_email_change(claims: dict, db):
    user = db.get(User, claims.get("sub"))
    if user is None or user.email != claims.get("from") or user.token_version != claims.get("v"):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This link has expired. Change your email again in Settings.")
    user.email, user.email_verified, user.reset_token_hash, user.reset_expires = claims["to"], True, None, None
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Another account uses that email now")
    return {"ok": True}


@router.post("/verify-email")
def verify_email(body: VerifyEmailIn, db: DB):
    try:
        claims = decode_token(body.token)
    except jwt.PyJWTError:
        claims = {}
    if claims.get("kind") == "email":
        return _finish_email_change(claims, db)
    user = db.get(User, claims.get("sub")) if claims.get("kind") == "verify" else None
    if user is None or user.email != claims.get("email"):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This link has expired. Log in and ask for a new one in Settings.")
    user.email_verified = True
    db.commit()
    return {"ok": True}


@router.post("/resend-verification", status_code=204)
def resend_verification(background: BackgroundTasks, db: DB, user_id: CurrentUserId):
    limits.hit(f"verify|{user_id}", 3, 3600, "We've already sent you a few. Please check your spam folder.")
    _send_verification(db.get(User, user_id), background)


# ---------------------------------------------------------------- forgot password

RESET_MINUTES = 60


def _start_reset(email: str) -> None:
    """Runs after the answer is sent, so its timing doesn't reveal whether the account exists."""
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        if user is None:
            return
        token = secrets.token_urlsafe(32)
        user.reset_token_hash = token_hash(token)
        user.reset_expires = datetime.now(timezone.utc) + timedelta(minutes=RESET_MINUTES)
        db.commit()
        # After the #, so browsers never send it to the server: it can't end up in access logs.
        link = f"{settings.public_url.rstrip('/')}/reset-password#token={token}"
        mail.send(
            user.email,
            "Reset your Lifelong password",
            f"{mail.greeting(user.full_name)}\n\nSomeone (hopefully you) asked to reset your Lifelong password. "
            f"Open this link within {RESET_MINUTES} minutes to choose a new one:\n\n{link}\n\n"
            "If it wasn't you, ignore this email: your password stays the same.",
        )


@router.post("/forgot-password")
def forgot_password(body: ForgotPasswordIn, request: Request, background: BackgroundTasks):
    """Emails a one-hour reset link. Always answers the same way, so nobody can test which emails have accounts."""
    email, too_many = body.email.lower(), "Too many reset requests. Please try again later."
    limits.hit(f"reset|{client_ip(request)}", 5, 3600, too_many)
    limits.hit(f"reset-account|{email}", 3, 3600, too_many)  # nobody's inbox gets flooded
    background.add_task(_start_reset, email)
    return {"ok": True}


@router.post("/reset-password", response_model=TokenOut)
def reset_password(body: ResetPasswordIn, request: Request, db: DB):
    user = db.scalar(select(User).where(User.reset_token_hash == token_hash(body.token)))
    expires = user.reset_expires if user else None
    if user is None or expires is None or expires < datetime.now(timezone.utc):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This reset link has expired or was already used. Please ask for a new one.")
    limits.check(f"reset-code|{user.id}", 8, WINDOW_SECONDS, limits.WRONG)
    _second_step(user, body.code, f"reset-code|{user.id}")
    user.password_hash = hash_secret(body.new_password)
    user.reset_token_hash = user.reset_expires = None
    user.email_verified = True  # they just opened a link sent to it
    sessions.end_all(db, user)  # including whoever might have known the old password
    return sessions.start(db, user, request)


@router.post("/claim", response_model=TokenOut, status_code=201)
def claim_account(body: ClaimAccountIn, request: Request, background: BackgroundTasks, db: DB):
    """A 14+ child creates their own login using a one-time code from a guardian."""
    key = f"claim|{client_ip(request)}"
    limits.check(key, MAX_FAILURES, WINDOW_SECONDS, limits.WRONG)
    code_owner = db.scalar(
        select(Profile).where(Profile.claim_code_hash == token_hash(body.code.strip().lower()), Profile.owner_user_id.is_(None))
    )
    expires = code_owner.claim_code_expires if code_owner else None
    if expires is None or expires < datetime.now(timezone.utc):
        limits.record(key)
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid or expired code")
    if db.scalar(select(User).where(User.email == body.email.lower())):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already registered")

    user = User(email=body.email.lower(), password_hash=hash_secret(body.password), full_name=code_owner.display_name, **_accepted_terms())
    db.add(user)
    db.flush()
    code_owner.owner_user_id = user.id
    code_owner.claim_code_hash = code_owner.claim_code_expires = None
    db.commit()
    _send_verification(user, background)
    return sessions.start(db, user, request)


@router.get("/me", response_model=MeOut)
def me(db: DB, user_id: CurrentUserId):
    user = db.get(User, user_id)
    own = db.scalar(select(Profile.id).where(Profile.owner_user_id == user_id))
    return MeOut(id=user.id, email=user.email, full_name=user.full_name, own_profile_id=own,
                 needs_email_check=settings.verify_emails and not user.email_verified, two_step=user.totp_enabled)


@router.patch("/me", response_model=MeOut)
def update_me(body: MeUpdate, db: DB, user_id: CurrentUserId):
    user = db.get(User, user_id)
    user.full_name = body.full_name.strip()
    db.commit()
    return me(db, user_id)


@router.post("/me/profile", response_model=MeOut, status_code=201)
def start_own_profile(body: OwnProfileIn, db: DB, user_id: CurrentUserId):
    """For adults who skipped "track my own health" at signup."""
    if db.scalar(select(Profile.id).where(Profile.owner_user_id == user_id)):
        raise HTTPException(status.HTTP_409_CONFLICT, "You already have your own health profile")
    if age_on(body.dob) < settings.adult_age:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Under-18s get an account from their guardian")
    user = db.get(User, user_id)
    profile = Profile(display_name=user.full_name, dob=body.dob, sex=body.sex, blood_group=body.blood_group, owner_user_id=user.id)
    db.add(profile)
    db.commit()
    sync_screening_appointments(db, profile)
    db.commit()
    return me(db, user_id)


@router.post("/change-password", response_model=TokenOut)
def change_password(body: ChangePasswordIn, request: Request, db: DB, actor: CurrentActor, user_id: CurrentUserId):
    """Also logs out every other device."""
    user = db.get(User, user_id)
    if not limits.check_password(user_id, lambda: verify_secret(body.current_password, user.password_hash)):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Current password is wrong")
    user.password_hash = hash_secret(body.new_password)
    user.reset_token_hash = user.reset_expires = None  # an old reset link must not undo this
    sessions.end_all(db, user, keep=actor.session_id)
    db.commit()
    return sessions.token(user, actor.session_id) if actor.session_id else sessions.start(db, user, request)


@router.post("/logout-all", status_code=204)
def logout_everywhere(db: DB, user_id: CurrentUserId):
    sessions.end_all(db, db.get(User, user_id))
    db.commit()


@router.delete("/account", status_code=204)
def delete_account(body: DeleteAccountIn, db: DB, user_id: CurrentUserId):
    """Deletes the login and (for adults) their own health profile and all its data. Children's profiles stay with
    their other guardians; if you are a child's only guardian, delete or hand over that profile first."""
    user = db.get(User, user_id)
    if not limits.check_password(user_id, lambda: verify_secret(body.password, user.password_hash)):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Password is wrong")

    for link in db.scalars(select(Guardianship).where(Guardianship.guardian_user_id == user_id)).all():
        child = link.profile
        others = [g for g in child.guardianships if g.guardian_user_id != user_id]
        if not others and child.owner_user_id is None:
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                f"You are the only guardian of {child.display_name}. Add another guardian or delete their profile first.",
            )
        db.delete(link)

    own = db.scalar(select(Profile).where(Profile.owner_user_id == user_id))
    if own and is_minor(own):
        # A teen leaving: records stay with their guardians, but their private data goes.
        own.owner_user_id = None
        erase_private_data(db, own)
    elif own:
        erase_profile(db, own)
    db.execute(delete(AccessGrant).where(AccessGrant.grantee_user_id == user_id))
    db.execute(delete(Conversation).where(Conversation.user_id == user_id))
    db.execute(delete(Notification).where(Notification.recipient == f"user:{user_id}"))
    db.delete(user)
    db.commit()
