import time
from collections import defaultdict, deque
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import select

from app.config import get_settings
from app.deps import DB, CurrentUserId
from app.models import Guardianship, Profile, User
from app.schemas import ChangePasswordIn, ClaimAccountIn, DeleteAccountIn, LoginIn, MeOut, MeUpdate, OwnProfileIn, SignupIn, TokenOut
from app.permissions import is_minor
from app.security import age_on, create_token, hash_secret, verify_secret
from app.services.erase import erase_private_data, erase_profile
from app.services.schedules import sync_screening_appointments

router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()

# Simple in-memory brute-force protection (per email + IP). Fine for a single-process deployment.
MAX_FAILURES, WINDOW_SECONDS = 5, 15 * 60
_failures: dict[str, deque[float]] = defaultdict(deque)


def _throttle_key(request: Request, email: str) -> str:
    return f"{email.lower()}|{request.client.host if request.client else '-'}"


def _check_throttle(key: str) -> None:
    attempts = _failures[key]
    while attempts and attempts[0] < time.monotonic() - WINDOW_SECONDS:
        attempts.popleft()
    if len(attempts) >= MAX_FAILURES:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Too many attempts. Try again in 15 minutes.")


def user_token(user: User) -> TokenOut:
    claims = {"sub": user.id, "kind": "user", "v": user.token_version}
    return TokenOut(access_token=create_token(claims, settings.access_token_minutes))


@router.post("/signup", response_model=TokenOut, status_code=201)
def signup(body: SignupIn, db: DB):
    if db.scalar(select(User).where(User.email == body.email.lower())):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already registered")
    user = User(email=body.email.lower(), password_hash=hash_secret(body.password), full_name=body.full_name)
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
    return user_token(user)


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, request: Request, db: DB):
    key = _throttle_key(request, body.email)
    _check_throttle(key)
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if user is None or not verify_secret(body.password, user.password_hash):
        _failures[key].append(time.monotonic())
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Wrong email or password")
    _failures.pop(key, None)
    return user_token(user)


@router.post("/claim", response_model=TokenOut, status_code=201)
def claim_account(body: ClaimAccountIn, request: Request, db: DB):
    """A 14+ child creates their own login using a one-time code from a guardian."""
    key = _throttle_key(request, "claim")
    _check_throttle(key)
    code_owner, now = None, datetime.now(timezone.utc)
    candidates = db.scalars(select(Profile).where(Profile.claim_code_hash.is_not(None), Profile.owner_user_id.is_(None)))
    for profile in candidates:
        expires = profile.claim_code_expires
        if expires and expires.replace(tzinfo=expires.tzinfo or timezone.utc) > now and verify_secret(
            body.code, profile.claim_code_hash
        ):
            code_owner = profile
            break
    if code_owner is None:
        _failures[key].append(time.monotonic())
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid or expired code")
    if db.scalar(select(User).where(User.email == body.email.lower())):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already registered")

    user = User(email=body.email.lower(), password_hash=hash_secret(body.password), full_name=code_owner.display_name)
    db.add(user)
    db.flush()
    code_owner.owner_user_id = user.id
    code_owner.claim_code_hash = code_owner.claim_code_expires = None
    db.commit()
    return user_token(user)


@router.get("/me", response_model=MeOut)
def me(db: DB, user_id: CurrentUserId):
    user = db.get(User, user_id)
    own = db.scalar(select(Profile.id).where(Profile.owner_user_id == user_id))
    return MeOut(id=user.id, email=user.email, full_name=user.full_name, own_profile_id=own)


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
def change_password(body: ChangePasswordIn, db: DB, user_id: CurrentUserId):
    """Also logs out every other device."""
    user = db.get(User, user_id)
    if not verify_secret(body.current_password, user.password_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Current password is wrong")
    user.password_hash = hash_secret(body.new_password)
    user.token_version += 1
    db.commit()
    return user_token(user)


@router.post("/logout-all", status_code=204)
def logout_everywhere(db: DB, user_id: CurrentUserId):
    db.get(User, user_id).token_version += 1
    db.commit()


@router.delete("/account", status_code=204)
def delete_account(body: DeleteAccountIn, db: DB, user_id: CurrentUserId):
    """Deletes the login and (for adults) their own health profile and all its data. Children's profiles stay with
    their other guardians; if you are a child's only guardian, delete or hand over that profile first."""
    user = db.get(User, user_id)
    if not verify_secret(body.password, user.password_hash):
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
    db.delete(user)
    db.commit()
