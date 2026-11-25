import hashlib
from datetime import date, datetime, timedelta, timezone

import bcrypt
import jwt

from app.config import get_settings

settings = get_settings()


def _bytes(secret: str) -> bytes:
    return secret.encode()[:72]  # all bcrypt looks at; newer versions raise an error on more


def hash_secret(secret: str) -> str:
    return bcrypt.hashpw(_bytes(secret), bcrypt.gensalt()).decode()


def verify_secret(secret: str, hashed: str) -> bool:
    return bcrypt.checkpw(_bytes(secret), hashed.encode())


_DUMMY = bcrypt.hashpw(b"nobody", bcrypt.gensalt())


def waste_time(secret: str) -> None:
    """Take as long as a real check, so response times don't reveal which emails have accounts."""
    bcrypt.checkpw(_bytes(secret), _DUMMY)


def token_hash(token: str) -> str:
    """For long random tokens (reset links, claim codes): fast to look up, useless if the database leaks."""
    return hashlib.sha256(token.encode()).hexdigest()


def create_token(claims: dict, minutes: int) -> str:
    payload = {**claims, "exp": datetime.now(timezone.utc) + timedelta(minutes=minutes)}
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_token(token: str) -> dict:
    return jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])


def age_on(dob: date, on: date | None = None) -> int:
    on = on or date.today()
    return on.year - dob.year - ((on.month, on.day) < (dob.month, dob.day))


def add_years(d: date, years: int) -> date:
    try:
        return d.replace(year=d.year + years)
    except ValueError:  # 29 Feb
        return d.replace(year=d.year + years, day=28)
