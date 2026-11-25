"""Two-step login with an authenticator app (TOTP), plus one-time recovery codes."""

import base64
import hashlib
import secrets
import time

import pyotp
from cryptography.fernet import Fernet, InvalidToken

from app.config import get_settings
from app.models import User
from app.security import token_hash

settings = get_settings()


def _box() -> Fernet:
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(b"two-step|" + settings.jwt_secret.encode()).digest()))


def new_secret(user: User) -> tuple[str, str]:
    secret = pyotp.random_base32()
    user.totp_secret = _box().encrypt(secret.encode()).decode()
    return secret, pyotp.TOTP(secret).provisioning_uri(name=user.email, issuer_name="Lifelong")


def check_totp(user: User, code: str) -> bool:
    """Each code works once. Allows 30 seconds of clock difference."""
    try:
        totp = pyotp.TOTP(_box().decrypt((user.totp_secret or "").encode()).decode())
    except InvalidToken:  # the server's secret was changed: recovery codes still work
        return False
    step = int(time.time()) // 30
    for s in (step - 1, step, step + 1):
        if s > (user.totp_last_step or 0) and secrets.compare_digest(totp.at(s * 30), code):
            user.totp_last_step = s
            return True
    return False


def new_recovery_codes(user: User) -> list[str]:
    codes = [f"{secrets.token_hex(3)}-{secrets.token_hex(3)}" for _ in range(8)]
    user.recovery_hashes = [token_hash(c) for c in codes]
    return codes


def check(user: User, code: str) -> bool:
    code = code.strip().lower().replace(" ", "")
    if code.isascii() and code.isdigit() and len(code) == 6:
        return check_totp(user, code)
    hashed = token_hash(code)
    if hashed in (user.recovery_hashes or []):
        user.recovery_hashes = [x for x in user.recovery_hashes if x != hashed]  # used up
        return True
    return False


def turn_off(user: User) -> None:
    user.totp_enabled, user.totp_secret, user.totp_last_step, user.recovery_hashes = False, None, None, []
