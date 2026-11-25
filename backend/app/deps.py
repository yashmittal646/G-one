from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Guardianship, Profile, User
from app.permissions import Actor
from app.security import decode_token

_bearer = HTTPBearer(auto_error=False)

DB = Annotated[Session, Depends(get_db)]


def current_actor(
    db: DB, creds: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]
) -> Actor:
    unauthorized = HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    if creds is None:
        raise unauthorized
    try:
        claims = decode_token(creds.credentials)
    except jwt.PyJWTError:
        raise unauthorized

    if claims.get("kind") == "user":
        user = db.get(User, claims["sub"])
        if user is None or claims.get("v", 0) != user.token_version:
            raise unauthorized
        return Actor(kind="user", user_id=claims["sub"])

    if claims.get("kind") == "child":
        profile = db.get(Profile, claims["sub"])
        # A child session dies once the child has their own login.
        if profile is None or profile.owner_user_id is not None:
            raise unauthorized
        # ...or once the guardian who started it signs out everywhere, changes password, or stops being a guardian.
        version = db.scalar(
            select(User.token_version)
            .join(Guardianship, Guardianship.guardian_user_id == User.id)
            .where(User.id == claims.get("by"), Guardianship.profile_id == profile.id)
        )
        if version is None or version != claims.get("v"):
            raise unauthorized
        return Actor(kind="child", profile_id=profile.id, started_by=claims.get("by"))

    raise unauthorized


CurrentActor = Annotated[Actor, Depends(current_actor)]


def current_user(actor: CurrentActor) -> str:
    if actor.kind != "user":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Requires a full account")
    return actor.user_id


CurrentUserId = Annotated[str, Depends(current_user)]
