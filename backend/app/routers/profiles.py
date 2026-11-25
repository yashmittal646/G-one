import secrets
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, BackgroundTasks, HTTPException, status
from sqlalchemy import func, select

from app import limits
from app.config import get_settings
from app.deps import DB, CurrentActor, CurrentUserId
from app.models import AccessGrant, AuditLog, GuardianInvite, Guardianship, Profile, User
from app.permissions import Actor, Role, is_guardian, is_minor, not_shared, require, resolve_role
from app.schemas import (
    AccessEntry,
    ClaimCodeOut,
    GuardianInviteIn,
    GuardianOut,
    ProfileIn,
    ProfileOut,
    ProfileUpdate,
    ShareIn,
    ShareOut,
    TokenOut,
)
from app.security import age_on, create_token, token_hash
from app.services import mail
from app.services.erase import erase_profile
from app.services.schedules import seed_vaccinations, sync_screening_appointments

router = APIRouter(prefix="/profiles", tags=["profiles"])
settings = get_settings()


def to_out(profile: Profile, role: Role) -> ProfileOut:
    return ProfileOut(
        id=profile.id,
        display_name=profile.display_name,
        dob=profile.dob,
        sex=profile.sex,
        blood_group=profile.blood_group,
        avatar=profile.avatar,
        mascot=profile.mascot,
        home_language=profile.home_language or "en",
        interests=profile.interests or [],
        dislikes=profile.dislikes or [],
        kid_color=profile.kid_color,
        voice_input=profile.voice_input,
        age=age_on(profile.dob),
        role=role.value,
        window="child" if is_minor(profile) else "adult",
        has_own_login=profile.owner_user_id is not None,
    )


def _confirmed(user: User) -> None:
    """Someone may have signed up with an email that isn't theirs: give access only to its proven owner."""
    if settings.verify_emails and not user.email_verified:
        raise HTTPException(status.HTTP_409_CONFLICT, "That person hasn't confirmed their email yet. Ask them to open the link we sent them.")


def _require_guardian(db, actor: Actor, profile_id: str) -> Profile:
    profile, role = require(db, actor, profile_id, "records:read")
    if role is not Role.guardian:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only a guardian can do this")
    return profile


@router.get("", response_model=list[ProfileOut])
def list_profiles(db: DB, actor: CurrentActor):
    if actor.kind == "child":
        return [to_out(db.get(Profile, actor.profile_id), Role.self_)]

    candidate_ids = set(db.scalars(select(Profile.id).where(Profile.owner_user_id == actor.user_id)))
    candidate_ids |= set(db.scalars(select(Guardianship.profile_id).where(Guardianship.guardian_user_id == actor.user_id)))
    candidate_ids |= set(db.scalars(select(AccessGrant.profile_id).where(AccessGrant.grantee_user_id == actor.user_id)))
    out = []
    for profile in db.scalars(select(Profile).where(Profile.id.in_(candidate_ids)).order_by(Profile.dob)):
        role, _ = resolve_role(db, actor, profile)
        if role is not Role.none:
            out.append(to_out(profile, role))
    return out


@router.post("", response_model=ProfileOut, status_code=201)
def create_child(body: ProfileIn, db: DB, user_id: CurrentUserId):
    """Add a child. The caller becomes their first guardian."""
    if age_on(body.dob) >= settings.adult_age:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Adults sign up for their own account")
    count = db.scalar(select(func.count(Guardianship.id)).where(Guardianship.guardian_user_id == user_id))
    if count >= settings.max_children_per_guardian:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You've reached the most children one account can add")
    profile = Profile(**body.model_dump(exclude={"vaccines_up_to_date", "guardian_consent"}))
    db.add(profile)
    db.flush()
    db.add(Guardianship(guardian_user_id=user_id, profile_id=profile.id, consented_at=datetime.now(timezone.utc)))
    db.commit()
    # Give a month's grace: something due last week may genuinely still be pending.
    seed_vaccinations(db, profile, date.today() - timedelta(days=30) if body.vaccines_up_to_date else None)
    sync_screening_appointments(db, profile)
    return to_out(profile, Role.guardian)


@router.get("/{profile_id}", response_model=ProfileOut)
def get_profile(profile_id: str, db: DB, actor: CurrentActor):
    profile, role = require(db, actor, profile_id, "records:read")
    return to_out(profile, role)


@router.patch("/{profile_id}", response_model=ProfileOut)
def update_profile(profile_id: str, body: ProfileUpdate, db: DB, actor: CurrentActor):
    profile, role = require(db, actor, profile_id, "records:write")
    not_shared(role)  # people it's shared with add records; they don't change who this person is
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(profile, k, v)
    db.commit()
    return to_out(profile, role)


@router.delete("/{profile_id}", status_code=204)
def delete_child_profile(profile_id: str, db: DB, actor: CurrentActor):
    """A guardian permanently deletes a child's profile and all its data (only before the child has their own login)."""
    profile = _require_guardian(db, actor, profile_id)
    if profile.owner_user_id:
        raise HTTPException(status.HTTP_409_CONFLICT, "This child has their own login now and can't be deleted by a guardian")
    erase_profile(db, profile)
    db.commit()


# ---------------------------------------------------------------- guardians


@router.get("/{profile_id}/guardians", response_model=list[GuardianOut])
def list_guardians(profile_id: str, db: DB, actor: CurrentActor):
    profile, role = require(db, actor, profile_id, "records:read")
    not_shared(role)  # guardians' email addresses are the family's business
    return [
        GuardianOut(user_id=g.guardian.id, full_name=g.guardian.full_name, email=g.guardian.email, relation=g.relation)
        for g in profile.guardianships
    ] + ([
        # No name until they accept: an email address shouldn't reveal who it belongs to.
        GuardianOut(user_id=i.user_id, full_name=i.user.email, email=i.user.email, relation=i.relation, pending=True)
        for i in db.scalars(select(GuardianInvite).where(GuardianInvite.profile_id == profile.id))
    ] if role is Role.guardian else [])


@router.post("/{profile_id}/guardians", response_model=GuardianOut, status_code=201)
def add_guardian(profile_id: str, body: GuardianInviteIn, background: BackgroundTasks, db: DB, actor: CurrentActor):
    """Any guardian can invite another (equal rights). They need an account, and must accept."""
    profile = _require_guardian(db, actor, profile_id)
    other = db.scalar(select(User).where(User.email == body.email.lower()))
    if other is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No account with that email - ask them to sign up first")
    _confirmed(other)
    if is_guardian(db, other.id, profile):
        raise HTTPException(status.HTTP_409_CONFLICT, "Already a guardian")
    if db.scalar(select(GuardianInvite.id).where(GuardianInvite.user_id == other.id, GuardianInvite.profile_id == profile.id)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Already invited. They can accept it on their home page.")
    limits.hit(f"invite|{actor.user_id}", 10, 24 * 3600, "That's a lot of invitations for one day. Please try again tomorrow.")
    db.add(GuardianInvite(user_id=other.id, profile_id=profile.id, invited_by=actor.user_id, relation=body.relation))
    db.commit()
    if settings.verify_emails:
        background.add_task(mail.send, other.email, "You have a guardian invitation in Lifelong",
                            f"{mail.greeting(other.full_name)}\n\nSomeone invited you to be a child's guardian in Lifelong. Log in to see who, and accept or "
                            f"decline:\n\n{settings.public_url.rstrip('/')}/app")
    return GuardianOut(user_id=other.id, full_name=other.email, email=other.email, relation=body.relation, pending=True)


@router.delete("/{profile_id}/guardians/{guardian_user_id}", status_code=204)
def remove_guardian(profile_id: str, guardian_user_id: str, db: DB, actor: CurrentActor):
    profile = _require_guardian(db, actor, profile_id)
    invite = db.scalar(select(GuardianInvite).where(GuardianInvite.user_id == guardian_user_id, GuardianInvite.profile_id == profile.id))
    if invite:
        db.delete(invite)
        db.commit()
        return
    if len(profile.guardianships) <= 1:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "A child needs at least one guardian")
    link = next((g for g in profile.guardianships if g.guardian_user_id == guardian_user_id), None)
    if link is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not a guardian")
    db.delete(link)
    db.commit()


# ---------------------------------------------------------------- child logins


@router.post("/{profile_id}/child-session", response_model=TokenOut)
def start_child_session(profile_id: str, db: DB, actor: CurrentActor):
    """Guardian hands the device to an under-14 child: returns a short-lived child-window token."""
    profile = _require_guardian(db, actor, profile_id)
    if age_on(profile.dob) >= settings.self_login_age or profile.owner_user_id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Children 14+ use their own login")
    version = db.get(User, actor.user_id).token_version
    token = create_token({"sub": profile.id, "kind": "child", "by": actor.user_id, "v": version, "sid": actor.session_id}, settings.child_session_minutes)
    return TokenOut(access_token=token)


@router.post("/{profile_id}/claim-code", response_model=ClaimCodeOut)
def create_claim_code(profile_id: str, db: DB, actor: CurrentActor):
    """Guardian generates a one-time code so a 14+ child can create their own private login.

    Former guardians may still do this after 18 for a child who never set up a login,
    otherwise the new adult would be locked out of their own records.
    """
    profile = db.get(Profile, profile_id)
    if profile is None or actor.kind != "user" or not is_guardian(db, actor.user_id, profile):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Profile not found")
    if age_on(profile.dob) < settings.self_login_age:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Own login is available from age {settings.self_login_age}")
    if profile.owner_user_id:
        raise HTTPException(status.HTTP_409_CONFLICT, "Child already has a login")
    code = secrets.token_hex(6)
    profile.claim_code_hash = token_hash(code)
    profile.claim_code_expires = datetime.now(timezone.utc) + timedelta(days=7)
    db.commit()
    return ClaimCodeOut(code=code, expires_at=profile.claim_code_expires)


# ---------------------------------------------------------------- sharing & audit (owner only)


def _require_owner(db, actor: Actor, profile_id: str) -> Profile:
    profile, role = require(db, actor, profile_id, "records:read")
    if role is not Role.self_ or actor.kind != "user":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the profile owner can do this")
    return profile


@router.post("/{profile_id}/shares", status_code=201)
def share_profile(profile_id: str, body: ShareIn, db: DB, actor: CurrentActor):
    profile = _require_owner(db, actor, profile_id)
    if is_minor(profile):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Sharing is available from 18; guardians already have access")
    allowed = {"records:read", "records:write", "growth:read", "growth:write"}
    if not set(body.scopes) <= allowed:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Scopes must be from {sorted(allowed)}")
    grantee = db.scalar(select(User).where(User.email == body.email.lower()))
    if grantee is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No account with that email")
    _confirmed(grantee)
    grant = db.scalar(
        select(AccessGrant).where(AccessGrant.profile_id == profile.id, AccessGrant.grantee_user_id == grantee.id)
    )
    if grant:
        grant.scopes = body.scopes
    else:
        db.add(AccessGrant(profile_id=profile.id, grantee_user_id=grantee.id, scopes=body.scopes))
    db.commit()
    return {"grantee": grantee.email, "scopes": body.scopes}


@router.get("/{profile_id}/shares", response_model=list[ShareOut])
def list_shares(profile_id: str, db: DB, actor: CurrentActor):
    profile = _require_owner(db, actor, profile_id)
    rows = db.execute(
        select(AccessGrant, User).join(User, User.id == AccessGrant.grantee_user_id).where(AccessGrant.profile_id == profile.id)
    ).all()
    return [ShareOut(user_id=u.id, full_name=u.full_name, email=u.email, scopes=g.scopes, since=g.created_at) for g, u in rows]


@router.delete("/{profile_id}/shares/{grantee_user_id}", status_code=204)
def revoke_share(profile_id: str, grantee_user_id: str, db: DB, actor: CurrentActor):
    profile = _require_owner(db, actor, profile_id)
    grant = db.scalar(
        select(AccessGrant).where(AccessGrant.profile_id == profile.id, AccessGrant.grantee_user_id == grantee_user_id)
    )
    if grant:
        db.delete(grant)
        db.commit()


AREAS = {
    "records": "health records",
    "growth": "growth & vitals",
    "learning": "lesson progress",
    "cycle": "period dates",
    "mood": "moods",
}


@router.get("/{profile_id}/audit", response_model=list[AccessEntry])
def access_log(profile_id: str, db: DB, actor: CurrentActor):
    """Who looked at my records, and when: one line per person per day."""
    profile = _require_owner(db, actor, profile_id)
    rows = db.scalars(
        select(AuditLog).where(AuditLog.profile_id == profile.id).order_by(AuditLog.created_at.desc()).limit(2000)
    ).all()
    user_ids = {r.actor.split(":", 1)[1] for r in rows if r.actor.startswith("user:")}
    users = {u.id: u for u in db.scalars(select(User).where(User.id.in_(user_ids)))} if user_ids else {}
    guardians = {g.guardian_user_id for g in profile.guardianships}

    grouped: dict[tuple[str, date], AccessEntry] = {}
    for r in rows:
        kind, _, who_id = r.actor.partition(":")
        day = r.created_at.date()
        if kind == "user":
            u = users.get(who_id)
            who = u.full_name if u else "A former user"
            relation = "you" if who_id == actor.user_id else "guardian" if who_id in guardians else "shared"
        else:
            who, relation = "Child window", "child window"
        entry = grouped.setdefault((r.actor, day), AccessEntry(who=who, relation=relation, day=day, areas=[], views=0))
        area, _, verb = r.action.partition(":")
        label = AREAS.get(area, area) + (" (changed)" if verb == "write" else "")
        if label not in entry.areas:
            entry.areas.append(label)
        entry.views += 1
    return list(grouped.values())
