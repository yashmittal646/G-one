"""Dashboard (one call for the home screen) and notifications."""

from datetime import date, timedelta

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, select

from app.deps import DB, CurrentActor
from app.models import Appointment, LabResult, Notification, Profile, Vaccination
from app.permissions import resolve_role
from app.routers.care import doses_for_day
from app.routers.profiles import list_profiles
from app.schemas import DashboardOut, NotificationOut

router = APIRouter(tags=["home"])


@router.get("/dashboard", response_model=DashboardOut)
def dashboard(db: DB, actor: CurrentActor):
    today = date.today()
    cards = []
    for p in list_profiles(db, actor):
        card: dict = {"profile": p}
        _, perms = resolve_role(db, actor, db.get(Profile, p.id))
        if "records:read" in perms:
            card["doses_pending_today"] = sum(d.status == "pending" for d in doses_for_day(p.id, db, actor))
            card["upcoming"] = db.scalars(
                select(Appointment)
                .where(
                    Appointment.profile_id == p.id,
                    Appointment.status == "upcoming",
                    Appointment.due_on <= today + timedelta(days=30),
                )
                .order_by(Appointment.due_on)
            ).all()
            card["vaccines_due"] = db.scalar(
                select(func.count(Vaccination.id)).where(
                    Vaccination.profile_id == p.id,
                    Vaccination.given_on.is_(None),
                    Vaccination.done_before_joining.is_(False),
                    Vaccination.due_on <= today + timedelta(days=14),
                )
            )
            card["labs_to_review"] = db.scalar(
                select(func.count(LabResult.id)).where(LabResult.profile_id == p.id, LabResult.confirmed.is_(False))
            )
        cards.append(card)
    unread = db.scalar(select(func.count(Notification.id)).where(Notification.recipient == actor.key, Notification.read.is_(False)))
    return {"profiles": cards, "unread_notifications": unread}


@router.get("/notifications", response_model=list[NotificationOut])
def list_notifications(db: DB, actor: CurrentActor, unread_only: bool = False):
    q = select(Notification).where(Notification.recipient == actor.key)
    if unread_only:
        q = q.where(Notification.read.is_(False))
    return db.scalars(q.order_by(Notification.created_at.desc()).limit(100)).all()


@router.post("/notifications/{notification_id}/read", status_code=204)
def mark_read(notification_id: str, db: DB, actor: CurrentActor):
    n = db.get(Notification, notification_id)
    if n is None or n.recipient != actor.key:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found")
    n.read = True
    db.commit()
