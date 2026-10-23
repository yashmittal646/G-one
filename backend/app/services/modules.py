from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ContentModule, Profile, PubertyEvent
from app.security import age_on


def unlocked_modules(db: Session, profile: Profile) -> list[ContentModule]:
    age = age_on(profile.dob)
    milestones = set(db.scalars(select(PubertyEvent.milestone).where(PubertyEvent.profile_id == profile.id)))
    return [
        m
        for m in db.scalars(select(ContentModule).order_by(ContentModule.min_age, ContentModule.title))
        if m.min_age <= age
        and (m.max_age is None or age <= m.max_age)
        and (m.sex is None or m.sex == profile.sex)
        and (m.requires_milestone is None or m.requires_milestone in milestones)
    ]
