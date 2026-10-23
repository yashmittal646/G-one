"""Local-disk file storage. Swap for S3/R2 later by keeping the same three functions."""

import uuid
from pathlib import Path

from app.config import get_settings

settings = get_settings()


def _path(key: str) -> Path:
    path = (settings.storage_dir / key).resolve()
    if settings.storage_dir.resolve() not in path.parents:
        raise ValueError("Invalid storage key")
    return path


def save(profile_id: str, data: bytes, suffix: str) -> str:
    key = f"{profile_id}/{uuid.uuid4().hex}{suffix}"
    path = _path(key)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return key


def load(key: str) -> bytes:
    return _path(key).read_bytes()


def path_of(key: str) -> Path:
    return _path(key)


def profile_dir(profile_id: str) -> Path:
    return _path(profile_id)
