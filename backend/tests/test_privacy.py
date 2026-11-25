"""The rules that matter most: who can see what."""

import json

from app.models import Profile
from tests.conftest import add_child, child_session, h, signup, years_ago


def child_token(client, parent, child_id) -> dict:
    r = client.post(f"/profiles/{child_id}/child-session", headers=h(parent))
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def chat(client, headers, conv_id, message) -> list[dict]:
    r = client.post(f"/conversations/{conv_id}/messages", headers=headers, json={"message": message})
    assert r.status_code == 200, r.text
    return [json.loads(line[6:]) for line in r.text.splitlines() if line.startswith("data: ")]


def test_new_child_gets_schedule_and_checkups(client):
    parent = signup(client)
    kid = add_child(client, parent, 1)
    vaccines = client.get(f"/profiles/{kid}/vaccinations", headers=h(parent)).json()
    assert any(v["vaccine"] == "MMR" for v in vaccines)
    appts = client.get(f"/profiles/{kid}/appointments", headers=h(parent)).json()
    assert any(a["rule_key"] == "well_child_infant" for a in appts)


def test_guardians_have_equal_rights_and_strangers_see_nothing(client):
    mum, dad, stranger = signup(client), signup(client), signup(client)
    kid = add_child(client, mum, 8)

    assert client.get(f"/profiles/{kid}", headers=h(dad)).status_code == 404
    r = client.post(f"/profiles/{kid}/guardians", headers=h(mum), json={"email": dad["email"], "relation": "father"})
    assert r.status_code == 201

    r = client.post(f"/profiles/{kid}/records", headers=h(dad), json={"kind": "illness", "title": "Fever"})
    assert r.status_code == 201
    assert len(client.get(f"/profiles/{kid}/records", headers=h(mum)).json()) == 1
    assert client.get(f"/profiles/{kid}/records", headers=h(stranger)).status_code == 404


def test_child_can_read_but_not_edit_medical_records(client):
    parent = signup(client)
    kid = add_child(client, parent, 9)
    child = child_token(client, parent, kid)
    assert client.get(f"/profiles/{kid}/records", headers=child).status_code == 200
    r = client.post(f"/profiles/{kid}/records", headers=child, json={"kind": "illness", "title": "x"})
    assert r.status_code == 403


def test_child_chat_is_private_from_guardians(client, fake_ai):
    parent = signup(client)
    kid = add_child(client, parent, 10)
    child = child_token(client, parent, kid)

    conv = client.post(f"/profiles/{kid}/conversations", headers=child).json()
    assert conv["persona"] == "child"
    events = chat(client, child, conv["id"], "Why do I have hair growing under my arms?")
    assert "".join(e.get("text", "") for e in events) == "Hello there"

    # Guardian can't list, read or delete it.
    assert client.get(f"/profiles/{kid}/conversations", headers=h(parent)).json() == []
    assert client.get(f"/conversations/{conv['id']}/messages", headers=h(parent)).status_code == 404
    assert client.delete(f"/conversations/{conv['id']}", headers=h(parent)).status_code == 404

    # Guardian's own chat about the child is separate and uses the guardian persona.
    gconv = client.post(f"/profiles/{kid}/conversations", headers=h(parent)).json()
    assert gconv["persona"] == "guardian"
    chat(client, h(parent), gconv["id"], "Is a fever of 101F worrying?")
    assert "health record" in fake_ai.last_system
    child_view = client.get(f"/profiles/{kid}/conversations", headers=child).json()
    assert [c["id"] for c in child_view] == [conv["id"]]


def test_safety_flag_is_visible_only_to_child(client, fake_ai):
    parent = signup(client)
    kid = add_child(client, parent, 7)
    child = child_token(client, parent, kid)
    conv = client.post(f"/profiles/{kid}/conversations", headers=child).json()

    events = chat(client, child, conv["id"], "my uncle touched my private parts and said it's our secret")
    done = events[-1]
    assert done["type"] == "done" and done["safety"]["category"] == "abuse"
    assert "1098" in done["safety"]["helplines"]
    assert "SAFEGUARDING ALERT" in fake_ai.last_reminder and "not your fault" in fake_ai.last_reminder.lower()

    assert len(client.get(f"/profiles/{kid}/safety-events", headers=child).json()["events"]) == 1
    assert client.get(f"/profiles/{kid}/safety-events", headers=h(parent)).status_code == 403


def test_teen_claims_own_login_at_14(client):
    parent = signup(client)
    kid = add_child(client, parent, 14)

    assert client.post(f"/profiles/{kid}/child-session", headers=h(parent)).status_code == 400
    code = client.post(f"/profiles/{kid}/claim-code", headers=h(parent)).json()["code"]
    r = client.post("/auth/claim", json={"code": code, "email": "teen@example.com", "password": "password123"})
    assert r.status_code == 201
    teen = {"Authorization": f"Bearer {r.json()['access_token']}"}

    profiles = client.get("/profiles", headers=teen).json()
    assert profiles[0]["role"] == "self" and profiles[0]["window"] == "child"
    # Code is single-use.
    assert client.post("/auth/claim", json={"code": code, "email": "x@example.com", "password": "password123"}).status_code == 400

    # Parent still manages records until 18 - and the teen can see that they looked.
    client.get(f"/profiles/{kid}/records", headers=h(parent))
    audit = client.get(f"/profiles/{kid}/audit", headers=teen).json()
    assert any(a["relation"] == "guardian" and "health records" in a["areas"] and a["views"] >= 1 for a in audit)


def test_guardian_access_ends_at_18_and_adult_can_reshare(client, db):
    parent = signup(client)
    kid = add_child(client, parent, 17)
    code = client.post(f"/profiles/{kid}/claim-code", headers=h(parent)).json()["code"]
    adult_tok = client.post("/auth/claim", json={"code": code, "email": "grown@example.com", "password": "password123"}).json()
    adult = {"Authorization": f"Bearer {adult_tok['access_token']}"}

    # Fast-forward: they turn 18.
    profile = db.get(Profile, kid)
    profile.dob = __import__("datetime").date.fromisoformat(years_ago(18, 1))
    db.commit()

    assert client.get(f"/profiles/{kid}/records", headers=h(parent)).status_code == 404
    me = client.get(f"/profiles/{kid}", headers=adult).json()
    assert me["window"] == "adult"
    assert client.post(f"/profiles/{kid}/records", headers=adult, json={"kind": "allergy", "title": "Dust"}).status_code == 201

    # The adult chooses to share records (but never chats) with the parent.
    r = client.post(f"/profiles/{kid}/shares", headers=adult, json={"email": parent["email"], "scopes": ["records:read"]})
    assert r.status_code == 201
    assert client.get(f"/profiles/{kid}/records", headers=h(parent)).status_code == 200
    assert client.post(f"/profiles/{kid}/conversations", headers=h(parent)).status_code == 403


def test_conversation_rename_is_owner_only(client, fake_ai):
    parent = signup(client)
    kid = add_child(client, parent, 8)
    conv = client.post(f"/profiles/{kid}/conversations", headers=h(parent)).json()
    r = client.patch(f"/conversations/{conv['id']}", headers=h(parent), json={"title": "  Fever questions "})
    assert r.status_code == 200 and r.json()["title"] == "Fever questions"
    child = child_session(client, parent, kid)
    assert client.patch(f"/conversations/{conv['id']}", headers=child, json={"title": "x"}).status_code == 404


def test_settings_endpoints(client):
    adult = signup(client)
    assert client.get("/auth/me", headers=h(adult)).json()["own_profile_id"] is None
    # Skipped "track my own health" at signup: start it later.
    assert client.post("/auth/me/profile", headers=h(adult), json={"dob": years_ago(10), "sex": "female"}).status_code == 400
    own = client.post("/auth/me/profile", headers=h(adult), json={"dob": years_ago(35), "sex": "female"}).json()["own_profile_id"]
    assert own and client.post("/auth/me/profile", headers=h(adult), json={"dob": years_ago(35), "sex": "female"}).status_code == 409

    # Rename the account.
    assert client.patch("/auth/me", headers=h(adult), json={"full_name": "  Priya Rao "}).json()["full_name"] == "Priya Rao"

    # Share with a doctor, see it listed, take it back.
    doctor = signup(client)
    assert client.post(f"/profiles/{own}/shares", headers=h(adult), json={"email": doctor["email"]}).status_code == 201
    shares = client.get(f"/profiles/{own}/shares", headers=h(adult)).json()
    assert [s["email"] for s in shares] == [doctor["email"]] and shares[0]["scopes"] == ["records:read"]
    client.get(f"/profiles/{own}/records", headers=h(doctor))
    log = client.get(f"/profiles/{own}/audit", headers=h(adult)).json()
    assert log[0]["relation"] == "shared" and log[0]["who"].startswith("User")
    client.delete(f"/profiles/{own}/shares/{shares[0]['user_id']}", headers=h(adult))
    assert client.get(f"/profiles/{own}/shares", headers=h(adult)).json() == []
    assert client.get(f"/profiles/{own}/shares", headers=h(doctor)).status_code in (403, 404)

    # Emergency link state follows create / revoke.
    assert client.get(f"/profiles/{own}/emergency-link", headers=h(adult)).json()["token"] is None
    token = client.post(f"/profiles/{own}/emergency-link", headers=h(adult)).json()["token"]
    assert client.get(f"/profiles/{own}/emergency-link", headers=h(adult)).json()["path"] == f"/emergency/{token}"
    client.delete(f"/profiles/{own}/emergency-link", headers=h(adult))
    assert client.get(f"/profiles/{own}/emergency-link", headers=h(adult)).json()["token"] is None


def test_production_safety_checks_and_headers(client):
    import pytest as _pytest

    from app.config import Settings, check_production

    with _pytest.raises(RuntimeError, match="JWT_SECRET"):
        check_production(Settings(environment="production", jwt_secret="change-me-in-.env", database_url="postgresql://x/y", public_url="https://a.b"))
    with _pytest.raises(RuntimeError, match="hosted database"):
        check_production(Settings(environment="production", jwt_secret="x" * 40, public_url="https://a.b"))
    check_production(Settings(environment="production", jwt_secret="x" * 40, database_url="postgresql://x/y", public_url="https://a.b"))

    r = client.get("/health/ready")
    assert r.status_code == 200
    r = client.get("/auth/me")
    assert r.headers["X-Content-Type-Options"] == "nosniff" and r.headers["Cache-Control"] == "no-store"


def test_signup_is_rate_limited(client, monkeypatch):
    from app.routers import auth as auth_router

    monkeypatch.setattr(auth_router.settings, "signups_per_hour", 2)
    auth_router._signups.clear()
    codes = [client.post("/auth/signup", json={"email": f"rate{i}@example.com", "password": "password123", "full_name": "R"}).status_code for i in range(3)]
    assert codes == [201, 201, 429]
    auth_router._signups.clear()


def test_forgot_and_reset_password(client, monkeypatch):
    from app.routers import auth as auth_router

    sent = []
    monkeypatch.setattr(auth_router.mail, "send", lambda to, subject, body: sent.append((to, body)))
    user = signup(client)
    other_device = h(user)

    # Unknown emails get the same answer, and nothing is sent.
    assert client.post("/auth/forgot-password", json={"email": "nobody@example.com"}).json() == {"ok": True}
    assert sent == []
    assert client.post("/auth/forgot-password", json={"email": user["email"]}).json() == {"ok": True}
    assert len(sent) == 1 and sent[0][0] == user["email"]
    token = sent[0][1].split("token=")[1].split()[0]

    assert client.post("/auth/reset-password", json={"token": "x" * 30, "new_password": "brandnew123"}).status_code == 400
    r = client.post("/auth/reset-password", json={"token": token, "new_password": "brandnew123"})
    assert r.status_code == 200
    # Old sessions are signed out; the new password works; the link works only once.
    assert client.get("/auth/me", headers=other_device).status_code == 401
    assert client.post("/auth/login", json={"email": user["email"], "password": "brandnew123"}).status_code == 200
    assert client.post("/auth/reset-password", json={"token": token, "new_password": "another1234"}).status_code == 400
    auth_router._resets.clear()
