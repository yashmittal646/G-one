"""Permanent deletion of a person's data."""

import shutil

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.models import AuditLog, Conversation, CycleEntry, MoodEntry, Notification, Profile, SafetyEvent
from app.services import storage


def erase_private_data(db: Session, profile: Profile) -> None:
    """Chats, safety events, period and mood logs - the things only the person themselves could see."""
    for model in (Conversation, SafetyEvent, CycleEntry, MoodEntry):
        db.execute(delete(model).where(model.profile_id == profile.id))
    profile.share_cycle_with_guardians = profile.share_mood_with_guardians = False


def erase_profile(db: Session, profile: Profile) -> None:
    """Everything: rows cascade via foreign keys; uploaded files are removed from disk."""
    profile_id = profile.id
    db.execute(delete(Notification).where(Notification.profile_id == profile_id))
    db.execute(delete(AuditLog).where(AuditLog.profile_id == profile_id))
    db.delete(profile)
    db.flush()
    shutil.rmtree(storage.profile_dir(profile_id), ignore_errors=True)
