"""Uploaded files (reports, prescriptions).

With a hosted Postgres database they are stored in the database itself: hosting disks are usually wiped on restart,
and this needs no second service. With local SQLite they go to a folder on disk.
"""

import shutil
import uuid
from pathlib import Path

from sqlalchemy import delete as sql_delete
from sqlalchemy import func, select

from app.config import get_settings
from app.database import SessionLocal, is_sqlite
from app.models import FileBlob

settings = get_settings()


class FileMissing(Exception):
    """The document exists but its file doesn't (e.g. uploaded on another machine's disk)."""


def _in_database() -> bool:
    return settings.file_storage == "database" or (settings.file_storage == "auto" and not is_sqlite)


def _path(key: str) -> Path:
    path = (settings.storage_dir / key).resolve()
    if settings.storage_dir.resolve() not in path.parents:
        raise ValueError("Invalid storage key")
    return path


def save(profile_id: str, data: bytes, suffix: str) -> str:
    key = f"{profile_id}/{uuid.uuid4().hex}{suffix}"
    if _in_database():
        with SessionLocal() as db:
            db.add(FileBlob(key=key, profile_id=profile_id, data=data))
            db.commit()
        return key
    path = _path(key)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return key


def load(key: str) -> bytes:
    if _in_database():
        with SessionLocal() as db:
            blob = db.get(FileBlob, key)
            if blob is not None:
                return blob.data
    # Also the fallback for files uploaded before the move to the database.
    try:
        return _path(key).read_bytes()
    except FileNotFoundError as e:
        raise FileMissing(key) from e


def used_bytes(profile_id: str) -> int:
    folder = _path(profile_id)
    on_disk = sum(f.stat().st_size for f in folder.iterdir()) if folder.is_dir() else 0
    if not _in_database():
        return on_disk
    with SessionLocal() as db:
        return on_disk + (db.scalar(select(func.sum(func.length(FileBlob.data))).where(FileBlob.profile_id == profile_id)) or 0)


def delete(key: str) -> None:
    if _in_database():
        with SessionLocal() as db:
            db.execute(sql_delete(FileBlob).where(FileBlob.key == key))
            db.commit()
    _path(key).unlink(missing_ok=True)


def delete_profile_files(profile_id: str) -> None:
    """Files on disk; those in the database go with the profile (ON DELETE CASCADE)."""
    shutil.rmtree(_path(profile_id), ignore_errors=True)
