"""Dashboard (one call for the home screen) and notifications."""

from datetime import date, datetime, timedelta

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, select

from app.deps import DB, CurrentActor
from app.models import Appointment, AuditLog, LabResult, Medication, Notification, Profile, Vaccination
from app.permissions import Role, roles_for
from app.services.medications import dose_status, is_active, load_logs
from app.routers.profiles import list_profiles
from app.schemas import DashboardOut, NotificationOut

router = APIRouter(tags=["home"])


@router.get("/dashboard", response_model=DashboardOut)
def dashboard(db: DB, actor: CurrentActor):
    """Everything for the home screen in a handful of queries, however big the family."""
    today, now = date.today(), datetime.now()
    out = list_profiles(db, actor)
    profiles = {p.id: p for p in db.scalars(select(Profile).where(Profile.id.in_([o.id for o in out])))}
    roles = roles_for(db, actor, list(profiles.values()))
    ids = [i for i, (_, perms) in roles.items() if "records:read" in perms]

    meds = [m for m in db.scalars(select(Medication).where(Medication.profile_id.in_(ids))) if is_active(m, today)] if ids else []
    logs = load_logs(db, [m.id for m in meds], today, today) if meds else {}
    pending: dict[str, int] = {}
    for m in meds:
        pending[m.profile_id] = pending.get(m.profile_id, 0) + sum(dose_status(m, today, s, logs, now) == "pending" for s in m.times)
    upcoming: dict[str, list] = {}
    if ids:
        for a in db.scalars(select(Appointment).where(Appointment.profile_id.in_(ids), Appointment.status == "upcoming",
                                                       Appointment.due_on <= today + timedelta(days=30)).order_by(Appointment.due_on)):
            upcoming.setdefault(a.profile_id, []).append(a)
    count = lambda q: dict(db.execute(q).all()) if ids else {}  # noqa: E731
    vaccines = count(select(Vaccination.profile_id, func.count(Vaccination.id)).where(
        Vaccination.profile_id.in_(ids), Vaccination.given_on.is_(None), Vaccination.done_before_joining.is_(False),
        Vaccination.due_on <= today + timedelta(days=14)).group_by(Vaccination.profile_id))
    labs = count(select(LabResult.profile_id, func.count(LabResult.id)).where(
        LabResult.profile_id.in_(ids), LabResult.confirmed.is_(False)).group_by(LabResult.profile_id))

    for i in ids:  # opening the home page counts as looking at these records
        if roles[i][0] in (Role.guardian, Role.grantee):
            db.add(AuditLog(actor=actor.key, profile_id=i, action="records:read"))
    db.commit()

    cards = []
    for o in out:
        card: dict = {"profile": o}
        if o.id in ids:
            card.update(doses_pending_today=pending.get(o.id, 0), upcoming=upcoming.get(o.id, []),
                        vaccines_due=vaccines.get(o.id, 0), labs_to_review=labs.get(o.id, 0))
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
