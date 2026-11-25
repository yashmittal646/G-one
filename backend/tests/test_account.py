"""Reminders, devices, two-step login, email change, invitations, backups, consent and help."""

import time
from datetime import datetime, timedelta, timezone

import pyotp
import pytest
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select

from app.main import app
from app.models import GuardianInvite, Guardianship, Notification, PushSubscription, User
from app.services import reminders
from tests.conftest import add_child, add_guardian, child_session, h, signup, years_ago

PUSH = {"endpoint": "https://fcm.googleapis.com/fcm/send/abc", "p256dh": "BKey", "auth": "Auth"}
NOON = datetime.now(timezone.utc).replace(hour=7, minute=0, second=0, microsecond=0)  # 12:30 in India


def me(client, user):
    return client.get("/auth/me", headers=h(user)).json()


def login(client, user, password="password123", **extra):
    return client.post("/auth/login", json={"email": user["email"], "password": password, **extra})


def note(db, user_id, kid, key, at):
    db.add(Notification(recipient=f"user:{user_id}", profile_id=kid, kind="vaccine", message="Kia: MMR due", dedupe_key=key, created_at=at))
    db.commit()


@pytest.fixture
def push_on(monkeypatch):
    sent = []
    monkeypatch.setattr(reminders.settings, "vapid_private_key", "x")
    monkeypatch.setattr(reminders.settings, "vapid_public_key", "pub")
    monkeypatch.setattr(reminders, "webpush", lambda sub, data, **k: sent.append((sub["endpoint"], data)))
    return sent


# ---------------------------------------------------------------- reminders


def test_one_private_message_a_day_and_only_if_asked(client, db, monkeypatch, push_on):
    mails = []
    monkeypatch.setattr(reminders.mail, "send", lambda to, subject, body: mails.append((to, subject + body)))
    parent = signup(client)
    kid, uid = add_child(client, parent, 5), me(client, parent)["id"]
    note(db, uid, kid, "t1", NOON - timedelta(hours=2))
    db.query(User).filter(User.id != uid).update({"remind_email": False, "remind_push": False})
    db.commit()
    assert reminders.send_digests(db, NOON) == 0  # off by default
    client.put("/reminders", headers=h(parent), json={"email": True})
    assert client.post("/reminders/push", headers=h(parent), json=PUSH).json()["push_devices"] == 1
    db.expire_all()
    assert reminders.send_digests(db, NOON - timedelta(hours=9)) == 0  # 03:30 in India: let them sleep
    assert reminders.send_digests(db, NOON) == 1 and reminders.send_digests(db, NOON + timedelta(hours=1)) == 0
    assert len(mails) == 1 and len(push_on) == 1
    assert not any(w in mails[0][1] + push_on[0][1] for w in ("Kia", "MMR", "vaccine"))  # nothing to read over a shoulder
    assert reminders.send_digests(db, NOON + timedelta(days=1)) == 0  # nothing new
    note(db, uid, kid, "t2", NOON + timedelta(hours=20))
    assert reminders.send_digests(db, NOON + timedelta(days=1)) == 1
    token = mails[-1][1].split("/unsubscribe#token=")[1].split()[0]
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401  # not a login
    assert client.post("/reminders/unsubscribe", json={"token": token}).status_code == 200
    assert client.get("/reminders", headers=h(parent)).json()["email"] is False


@pytest.mark.parametrize("url", ["http://fcm.googleapis.com/x", "https://localhost/x", "https://169.254.169.254/x", "https://evil.com/fcm.googleapis.com",
                                 "https://fcm.googleapis.com.evil.com/x", "https://fcm.googleapis.com@evil.com/x", "https://fcm.googleapis.com:22/x", "https://[bad"])
def test_the_server_only_calls_real_push_services(client, push_on, url):
    assert client.post("/reminders/push", headers=h(signup(client)), json={**PUSH, "endpoint": url}).status_code == 400


def test_dead_devices_are_forgotten_and_shared_ones_change_hands(client, db, monkeypatch, push_on):
    a, b = signup(client), signup(client)
    for u in (a, b):
        client.post("/reminders/push", headers=h(u), json={**PUSH, "endpoint": PUSH["endpoint"] + "shared"})
    assert client.get("/reminders", headers=h(a)).json()["push_devices"] == 0  # b logged in on the same phone

    class Gone:
        status_code = 410

    def gone(*_, **__):
        raise reminders.WebPushException("gone", response=Gone())

    monkeypatch.setattr(reminders, "webpush", gone)
    assert client.post("/reminders/test", headers=h(b)).json() == {"sent": 0}
    assert db.scalar(select(PushSubscription).where(PushSubscription.endpoint == PUSH["endpoint"] + "shared")) is None


def test_daily_run_needs_the_secret(client, monkeypatch):
    from app.routers import account

    ran = []
    monkeypatch.setattr(account, "run_daily", lambda: ran.append(1))
    assert client.post("/internal/run-daily", headers={"X-Cron-Secret": ""}).status_code == 403
    monkeypatch.setattr(account.settings, "cron_secret", "s" * 30)
    assert client.post("/internal/run-daily", headers={"X-Cron-Secret": "wrong"}).status_code == 403
    assert client.post("/internal/run-daily", headers={"X-Cron-Secret": "s" * 30}).status_code == 202 and ran


# ---------------------------------------------------------------- devices


def test_devices_can_be_signed_out_one_by_one(client):
    parent = signup(client)
    kid = add_child(client, parent, 6)
    phone = {"Authorization": "Bearer " + client.post("/auth/login", headers={"User-Agent": "Mozilla/5.0 (iPhone) Safari/1"}, json={"email": parent["email"], "password": "password123"}).json()["access_token"]}
    kid_on_phone = {"Authorization": "Bearer " + client.post(f"/profiles/{kid}/child-session", headers=phone).json()["access_token"]}
    rows = client.get("/auth/sessions", headers=h(parent)).json()
    other = next(s for s in rows if not s["current"])
    assert len(rows) == 2 and other["device"] == "Safari on iPhone"
    assert client.delete(f"/auth/sessions/{other['id']}", headers=h(signup(client))).status_code == 404
    assert client.delete(f"/auth/sessions/{other['id']}", headers=h(parent)).status_code == 204
    assert client.get("/auth/me", headers=phone).status_code == 401 and client.get(f"/profiles/{kid}", headers=kid_on_phone).status_code == 401
    assert me(client, parent)["email"] == parent["email"]
    assert client.post("/auth/logout", headers=h(parent)).status_code == 204
    assert client.get("/auth/me", headers=h(parent)).status_code == 401  # a copied token is dead after log out


def test_kid_mode_returns_to_the_same_device(client):
    parent = signup(client)
    child = child_session(client, parent, add_child(client, parent, 6))
    back = client.post("/auth/exit-kid-mode", headers=child, json={"password": "password123"}).json()["access_token"]
    assert len(client.get("/auth/sessions", headers={"Authorization": f"Bearer {back}"}).json()) == 1


def test_changing_password_keeps_only_this_device(client):
    parent = signup(client)
    login(client, parent)
    t = client.post("/auth/change-password", headers=h(parent), json={"current_password": "password123", "new_password": "newpassword1"}).json()["access_token"]
    assert [s["current"] for s in client.get("/auth/sessions", headers={"Authorization": f"Bearer {t}"}).json()] == [True]


# ---------------------------------------------------------------- two-step login


def two_step(client, user):
    secret = client.post("/auth/two-step/start", headers=h(user), json={"password": "password123"}).json()["secret"]
    used = pyotp.TOTP(secret).now()
    codes = client.post("/auth/two-step/enable", headers=h(user), json={"code": used}).json()["codes"]
    totp = pyotp.TOTP(secret)
    totp.used = used
    return totp, codes


def test_two_step_login(client, db):
    user = signup(client)
    assert client.post("/auth/two-step/start", headers=h(user), json={"password": "wrong-one"}).status_code == 400
    totp, recovery = two_step(client, user)
    assert me(client, user)["two_step"] and len(recovery) == 8
    row = db.scalar(select(User).where(User.email == user["email"]))
    assert totp.secret not in row.totp_secret and recovery[0] not in str(row.recovery_hashes)  # not readable in the database
    assert login(client, user).status_code == 428
    assert login(client, user, "wrong-password").status_code == 401  # the code is only asked for after the right password
    assert login(client, user, code="000000").status_code == 401
    assert login(client, user, code=totp.used).status_code == 401  # already used to turn it on
    nxt = totp.at(int(time.time()) + 30)
    assert login(client, user, code=nxt).status_code == 200 and login(client, user, code=nxt).status_code == 401
    assert login(client, user, code=recovery[0]).status_code == 200 and login(client, user, code=recovery[0]).status_code == 401
    assert client.post("/auth/two-step/disable", headers=h(user), json={"password": "password123", "code": "123456"}).status_code == 400
    assert client.post("/auth/two-step/disable", headers=h(user), json={"password": "password123", "code": recovery[1]}).status_code == 204
    assert login(client, user).status_code == 200


def test_two_step_guesses_are_limited(client):
    user = signup(client)
    two_step(client, user)
    codes = [login(client, user, code=f"{i:06d}").status_code for i in range(7)]
    assert 429 in codes and 200 not in codes


def test_a_reset_link_alone_does_not_beat_two_step(client, monkeypatch):
    from app.routers import auth

    mails = []
    monkeypatch.setattr(auth.mail, "send", lambda to, s, b: mails.append(b))
    user = signup(client)
    _, recovery = two_step(client, user)
    client.post("/auth/forgot-password", json={"email": user["email"]})
    token = mails[-1].split("#token=")[1].split()[0]
    body = {"token": token, "new_password": "attacker123"}
    assert client.post("/auth/reset-password", json=body).status_code == 428
    assert client.post("/auth/reset-password", json={**body, "code": "000000"}).status_code == 401
    assert login(client, user).status_code == 428  # the old password still stands
    assert client.post("/auth/reset-password", json={**body, "code": recovery[0]}).status_code == 200


# ---------------------------------------------------------------- email


def test_change_email_without_mail_server(client):
    user, other = signup(client), signup(client)
    go = lambda new, pw="password123": client.post("/auth/change-email", headers=h(user), json={"password": pw, "new_email": new}).status_code  # noqa: E731
    assert go("new1@example.com", "wrong-one") == 400 and go(other["email"]) == 409
    assert go("New1@Example.com") == 200 and me(client, user)["email"] == "new1@example.com"


def test_change_email_needs_the_new_inbox(client, monkeypatch):
    from app.routers import account

    mails = []
    monkeypatch.setattr(account.mail, "send", lambda to, s, b: mails.append((to, b)))
    monkeypatch.setattr(account.settings, "smtp_host", "x")
    user = signup(client)
    ask = lambda to: client.post("/auth/change-email", headers=h(user), json={"password": "password123", "new_email": to})  # noqa: E731
    assert ask("fresh@example.com").json() == {"changed": False} and me(client, user)["email"] == user["email"]
    assert any(to == user["email"] and "wasn't you" in b for to, b in mails)  # the old inbox is warned
    token = next(b for to, b in mails if to == "fresh@example.com").split("#token=")[1].split()[0]
    assert client.post("/auth/verify-email", json={"token": token}).status_code == 200
    assert me(client, user)["email"] == "fresh@example.com"
    assert client.post("/auth/verify-email", json={"token": token}).status_code == 400  # once
    # Changing the password cancels a pending change.
    ask("thief@example.com")
    token = next(b for to, b in mails if to == "thief@example.com").split("#token=")[1].split()[0]
    client.post("/auth/change-password", headers=h(user), json={"current_password": "password123", "new_password": "newpassword1"})
    assert client.post("/auth/verify-email", json={"token": token}).status_code == 400


# ---------------------------------------------------------------- invitations


def test_guardians_must_accept(client, db):
    mum, dad, stranger = signup(client), signup(client), signup(client)
    kid = add_child(client, mum, 8)
    r = client.post(f"/profiles/{kid}/guardians", headers=h(mum), json={"email": dad["email"]})
    assert r.json()["pending"] and r.json()["full_name"] == dad["email"]  # no name given away
    assert client.get(f"/profiles/{kid}", headers=h(dad)).status_code == 404  # nothing shared yet
    assert client.post(f"/profiles/{kid}/guardians", headers=h(mum), json={"email": dad["email"]}).status_code == 409
    invite = client.get("/invites", headers=h(dad)).json()[0]
    assert invite["child"] == "Kid" and client.get("/invites", headers=h(stranger)).json() == []
    assert client.post(f"/invites/{invite['id']}/accept", headers=h(stranger)).status_code == 404
    assert client.post(f"/invites/{invite['id']}/accept", headers=h(dad)).status_code == 204
    assert client.get(f"/profiles/{kid}", headers=h(dad)).status_code == 200
    assert all(g.consented_at for g in db.scalars(select(Guardianship).where(Guardianship.profile_id == kid)))
    assert client.get("/invites", headers=h(dad)).json() == []


def test_invites_can_be_declined_withdrawn_and_die_with_the_inviter(client, db):
    mum, dad, aunt = signup(client), signup(client), signup(client)
    kid = add_child(client, mum, 8)
    invite = lambda who, by=mum: client.post(f"/profiles/{kid}/guardians", headers=h(by), json={"email": who["email"]}).json()["user_id"]  # noqa: E731
    mine = lambda who: client.get("/invites", headers=h(who)).json()  # noqa: E731
    invite(dad)
    assert client.post(f"/invites/{mine(dad)[0]['id']}/decline", headers=h(dad)).status_code == 204 and mine(dad) == []
    uid = invite(dad)
    assert client.delete(f"/profiles/{kid}/guardians/{uid}", headers=h(mum)).status_code == 204 and mine(dad) == []
    add_guardian(client, mum, dad, kid)
    invite(aunt, by=dad)
    old = mine(aunt)[0]["id"]
    client.delete(f"/profiles/{kid}/guardians/{me(client, dad)['id']}", headers=h(mum))
    assert mine(aunt) == [] and client.post(f"/invites/{old}/accept", headers=h(aunt)).status_code == 404
    assert client.get(f"/profiles/{kid}", headers=h(aunt)).status_code == 404
    assert db.scalar(select(GuardianInvite).where(GuardianInvite.profile_id == kid)) is None


def test_account_with_everything_can_be_deleted(client, push_on, fake_ai):
    user, friend = signup(client), signup(client, dob=years_ago(30), sex="female")
    kid = add_child(client, friend, 8)
    add_guardian(client, friend, user, kid)
    own = me(client, friend)["own_profile_id"]
    client.post(f"/profiles/{own}/shares", headers=h(friend), json={"email": user["email"], "scopes": ["records:read"]})
    cid = client.post(f"/profiles/{kid}/conversations", headers=h(user)).json()["id"]
    client.post(f"/conversations/{cid}/messages", headers=h(user), json={"message": "hello"})
    client.post("/reminders/push", headers=h(user), json={**PUSH, "endpoint": PUSH["endpoint"] + "del"})
    client.post(f"/profiles/{add_child(client, friend, 3)}/guardians", headers=h(friend), json={"email": user["email"]})
    assert client.request("DELETE", "/auth/account", headers=h(user), json={"password": "password123"}).status_code == 204


# ---------------------------------------------------------------- consent, help, alerts, backups


def test_agreements_are_required(client):
    raw = TestClient(app)
    body = {"email": "noterms@example.com", "password": "password123", "full_name": "N"}
    assert raw.post("/auth/signup", json=body).status_code == 422 and raw.post("/auth/signup", json={**body, "accept_terms": False}).status_code == 422
    parent = signup(client)
    assert raw.post("/profiles", headers=h(parent), json={"display_name": "K", "dob": "2020-01-01", "sex": "male"}).status_code == 422


def test_help_requests_are_kept_and_limited(client):
    body = {"email": "a@example.com", "topic": "problem", "message": "The button does nothing"}
    assert [client.post("/support", json=body).status_code for _ in range(4)] == [201, 201, 201, 429]


def test_crash_alerts_say_where_but_not_what(monkeypatch):
    from app.services import alerts

    sent = []
    monkeypatch.setattr(alerts.settings, "alert_email", "ops@example.com")
    monkeypatch.setattr(alerts.settings, "smtp_host", "x")
    monkeypatch.setattr(alerts.mail, "send", lambda to, s, b: sent.append(b))
    alerts._last.clear()
    for _ in range(3):
        alerts.crash("GET /profiles/" + "a" * 32 + "/records", ValueError("Kia has asthma"))
    time.sleep(0.3)
    assert len(sent) == 1 and "asthma" not in sent[0] and "a" * 32 not in sent[0] and "/records" in sent[0]


def test_backup_restores_everything_and_is_unreadable_without_the_key(client, monkeypatch, tmp_path):
    from app.database import engine
    from scripts import backup

    parent = signup(client)
    kid = add_child(client, parent, 5)
    client.post(f"/profiles/{kid}/records", headers=h(parent), json={"kind": "allergy", "title": "Peanuts-unique"})
    monkeypatch.setattr(backup.settings, "backup_key", Fernet.generate_key().decode())
    for _ in range(16):
        file = backup.save(tmp_path)
        time.sleep(1.01) if _ < 1 else file.rename(tmp_path / f"lifelong-2020-01-{_:02d}-000000.backup") if _ < 15 else None
    assert len(list(tmp_path.glob("*.backup"))) == backup.KEEP
    data = file.read_bytes()
    assert b"Peanuts" not in data
    target = create_engine(f"sqlite:///{(tmp_path / 'new.db').as_posix()}")
    assert backup.restore(backup.load(data), target)["users"] > 0
    with target.connect() as c:
        assert c.exec_driver_sql("select count(*) from medical_records where title='Peanuts-unique'").scalar() == 1
    with pytest.raises(SystemExit):
        backup.restore(backup.load(data), target)  # never on top of existing data
    monkeypatch.setattr(backup.settings, "backup_key", Fernet.generate_key().decode())
    with pytest.raises(SystemExit):
        backup.load(data)
    target.dispose()
    assert engine is not None
