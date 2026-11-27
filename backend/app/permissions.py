"""Who may do what to whose data.

Every route that touches a profile goes through `require()`. Roles:

  SELF      the person themselves (an adult, a 14+ child with their own login,
            or an under-14 child in a guardian-started child session)
  GUARDIAN  any guardian, all with equal rights, until the profile turns 18
  GRANTEE   someone an adult explicitly shared specific scopes with

Permission strings are "<area>:<read|write>". Areas:

  records   illnesses, documents, prescriptions, labs, appointments, vaccinations
  growth    growth measurements and puberty milestones
  records   also: medications, vitals, symptoms, family history, care team
  learning  age-gated educational modules and progress
  chat      the profile's OWN private AI conversations (never guardians)
  cycle     period tracking   - private; guardians read only if the person opts in
  mood      mood check-ins    - private; guardians read only if the person opts in
"""

from dataclasses import dataclass
from enum import StrEnum

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import AccessGrant, AuditLog, Guardianship, Profile
from app.security import age_on

settings = get_settings()


@dataclass(frozen=True)
class Actor:
    kind: str  # "user" | "child"
    user_id: str | None = None  # set for kind == "user"
    profile_id: str | None = None  # set for kind == "child"
    started_by: str | None = None  # guardian who opened the child session
    session_id: str | None = None  # the signed-in device (for a child session: the guardian's)

    @property
    def key(self) -> str:
        return f"user:{self.user_id}" if self.kind == "user" else f"child:{self.profile_id}"


class Role(StrEnum):
    self_ = "self"
    guardian = "guardian"
    grantee = "grantee"
    none = "none"


_PRIVATE = {"chat:read", "chat:write", "cycle:read", "cycle:write", "mood:read", "mood:write"}
_MINOR_SELF = {"records:read", "growth:read", "growth:write", "learning:read", "learning:write"} | _PRIVATE
_ADULT_SELF = _MINOR_SELF | {"records:write"}
_GUARDIAN = {"records:read", "records:write", "growth:read", "growth:write", "learning:read"}


def _guardian_perms(profile: Profile) -> set[str]:
    perms = set(_GUARDIAN)
    if profile.share_cycle_with_guardians:
        perms.add("cycle:read")
    if profile.share_mood_with_guardians:
        perms.add("mood:read")
    return perms


def is_minor(profile: Profile) -> bool:
    return age_on(profile.dob) < settings.adult_age


def resolve_role(db: Session, actor: Actor, profile: Profile) -> tuple[Role, set[str]]:
    if actor.kind == "child":
        if actor.profile_id == profile.id:
            return Role.self_, _MINOR_SELF
        return Role.none, set()

    if profile.owner_user_id == actor.user_id:
        return Role.self_, _MINOR_SELF if is_minor(profile) else _ADULT_SELF

    if is_minor(profile) and db.scalar(
        select(Guardianship.id).where(
            Guardianship.profile_id == profile.id, Guardianship.guardian_user_id == actor.user_id
        )
    ):
        return Role.guardian, _guardian_perms(profile)

    grant = db.scalar(
        select(AccessGrant).where(AccessGrant.profile_id == profile.id, AccessGrant.grantee_user_id == actor.user_id)
    )
    if grant:
        # Grants can never expose private areas.
        return Role.grantee, set(grant.scopes) - _PRIVATE

    return Role.none, set()


def roles_for(db: Session, actor: Actor, profiles: list[Profile]) -> dict[str, tuple[Role, set[str]]]:
    """resolve_role for many profiles in two queries (the database is a network trip away)."""
    if actor.kind == "child":
        return {p.id: resolve_role(db, actor, p) for p in profiles}
    ids = [p.id for p in profiles]
    guarded = set(db.scalars(select(Guardianship.profile_id).where(Guardianship.profile_id.in_(ids), Guardianship.guardian_user_id == actor.user_id)))
    grants = {g.profile_id: g for g in db.scalars(select(AccessGrant).where(AccessGrant.profile_id.in_(ids), AccessGrant.grantee_user_id == actor.user_id))}
    out = {}
    for p in profiles:
        if p.owner_user_id == actor.user_id:
            out[p.id] = (Role.self_, _MINOR_SELF if is_minor(p) else _ADULT_SELF)
        elif is_minor(p) and p.id in guarded:
            out[p.id] = (Role.guardian, _guardian_perms(p))
        elif p.id in grants:
            out[p.id] = (Role.grantee, set(grants[p.id].scopes) - _PRIVATE)
        else:
            out[p.id] = (Role.none, set())
    return out


def require(db: Session, actor: Actor, profile_id: str, permission: str) -> tuple[Profile, Role]:
    profile = db.get(Profile, profile_id)
    if profile is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Profile not found")

    role, perms = resolve_role(db, actor, profile)
    if role is Role.none:
        # Don't reveal that the profile exists.
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Profile not found")
    if permission not in perms:
        raise HTTPException(status.HTTP_403_FORBIDDEN, f"Not allowed: {permission}")

    if role in (Role.guardian, Role.grantee):
        db.add(AuditLog(actor=actor.key, profile_id=profile.id, action=permission))
        db.commit()
    return profile, role


def not_shared(role: Role) -> None:
    if role is Role.grantee:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the person themselves or a guardian can do this")


def is_guardian(db: Session, user_id: str, profile: Profile) -> bool:
    return bool(
        db.scalar(
            select(Guardianship.id).where(
                Guardianship.profile_id == profile.id, Guardianship.guardian_user_id == user_id
            )
        )
    )
