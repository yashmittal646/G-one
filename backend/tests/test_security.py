"""Attacks that must keep failing."""

import pytest

from app.main import app
from app.models import User
from tests.conftest import add_child, child_session, h, signup, years_ago

PDF = b"%PDF-1.4 junk"


def adult(client):
    return signup(client, dob=years_ago(35), sex="female")


def own_id(client, user):
    return client.get("/auth/me", headers=h(user)).json()["own_profile_id"]


def test_every_route_needs_a_login_except_the_public_ones(client):
    public = {"/auth/signup", "/auth/login", "/auth/forgot-password", "/auth/reset-password", "/auth/verify-email",
              "/auth/claim", "/emergency/{token}", "/health", "/health/ready"}
    for path, ops in app.openapi()["paths"].items():
        for method in ops:
            r = client.request(method, path.replace("{", "").replace("}", ""), json={})
            assert path in public or r.status_code in (401, 403), f"{method} {path} -> {r.status_code}"


def test_strangers_reach_no_profile_route(client):
    kid = add_child(client, signup(client), 8)
    stranger = h(signup(client))
    for path, ops in app.openapi()["paths"].items():
        if not path.startswith("/profiles/{profile_id}") or path.endswith("/family-history/conditions"):
            continue
        for method in ops:
            r = client.request(method, path.replace("{profile_id}", kid).replace("{", "").replace("}", ""), headers=stranger)
            assert r.status_code in (403, 404, 422), f"{method} {path} -> {r.status_code}"


@pytest.mark.parametrize("how", ["logout-all", "password", "removed"])
def test_kid_mode_ends_with_the_guardians_session(client, how):
    parent, other = signup(client), signup(client)
    kid = add_child(client, parent, 6)
    child = child_session(client, parent, kid)
    assert client.get(f"/profiles/{kid}", headers=child).status_code == 200
    if how == "logout-all":
        client.post("/auth/logout-all", headers=h(parent))
    elif how == "password":
        client.post("/auth/change-password", headers=h(parent), json={"current_password": "password123", "new_password": "newpassword1"})
    else:
        client.post(f"/profiles/{kid}/guardians", headers=h(parent), json={"email": other["email"]})
        me = client.get("/auth/me", headers=h(parent)).json()["id"]
        client.delete(f"/profiles/{kid}/guardians/{me}", headers=h(other))
    assert client.get(f"/profiles/{kid}", headers=child).status_code == 401


def test_shared_access_cannot_publish_or_rewrite_the_person(client):
    owner, doctor = adult(client), signup(client)
    pid = own_id(client, owner)
    client.post(f"/profiles/{pid}/shares", headers=h(owner), json={"email": doctor["email"], "scopes": ["records:read", "records:write"]})
    client.post(f"/profiles/{pid}/growth", headers=h(owner), json={"measured_on": "2026-01-01", "height_cm": 160, "weight_kg": 60})
    d = h(doctor)
    assert client.get(f"/profiles/{pid}/records", headers=d).status_code == 200
    for method, url in (("post", "emergency-link"), ("get", "emergency-link"), ("delete", "emergency-link")):
        assert client.request(method, f"/profiles/{pid}/{url}", headers=d).status_code == 403
    assert client.get(f"/profiles/{pid}/guardians", headers=d).status_code == 403
    assert client.patch(f"/profiles/{pid}", headers=d, json={"display_name": "Hacked"}).status_code == 403
    # Growth wasn't shared, so it isn't in the timeline or the export either.
    assert all(i["kind"] != "growth" for i in client.get(f"/profiles/{pid}/timeline", headers=d).json())
    assert "growth" not in client.get(f"/profiles/{pid}/export", headers=d).json()


def test_hostile_numbers_files_and_sizes_never_crash_the_server(client):
    parent = signup(client)
    kid = add_child(client, parent, 6)
    g = lambda url: client.get(f"/profiles/{kid}/{url}", headers=h(parent)).status_code  # noqa: E731
    for url in ("medications/adherence?days=1000000000", "vitals?days=1000000000000", "appointments?within_days=1000000000", "timeline?limit=-5"):
        assert g(url) == 422
    post = lambda url, **j: client.post(f"/profiles/{kid}/{url}", headers=h(parent), json=j).status_code  # noqa: E731
    assert post("appointments", kind="checkup", title="x", due_on="2026-01-01", recurrence_months=10**9) == 422
    assert post("prescriptions", prescribed_on="2026-01-01", medications=[{"name": "x", "days": 10**9}]) == 422
    assert post("records", kind="illness", title="a", notes="n" * 2_000_000) == 413
    for dob in ("2090-01-01", "1800-01-01"):
        assert client.post("/profiles", headers=h(parent), json={"display_name": "F", "dob": dob, "sex": "male"}).status_code == 422
    assert client.post("/auth/login", json={"email": parent["email"], "password": "p" * 150}).status_code == 401
    big = client.post(f"/profiles/{kid}/documents", headers=h(parent), files={"file": ("a.pdf", PDF + b"0" * 17_000_000, "application/pdf")}, data={"kind": "report", "title": "t"})
    assert big.status_code == 413
    doc = client.post(f"/profiles/{kid}/documents", headers=h(parent), files={"file": ("a.pdf", PDF, "application/pdf")}, data={"kind": "report", "title": "t"}).json()
    assert client.post(f"/profiles/{kid}/documents/{doc['id']}/extract", headers=h(parent)).status_code == 422


def test_storage_and_children_are_capped(client, monkeypatch):
    from app.routers import profiles, records

    parent = signup(client)
    kid = add_child(client, parent, 6)
    up = lambda: client.post(f"/profiles/{kid}/documents", headers=h(parent), files={"file": ("a.pdf", PDF * 60_000, "application/pdf")}, data={"kind": "report", "title": "t"}).status_code  # noqa: E731
    monkeypatch.setattr(records.settings, "max_files_mb_per_profile", 1)
    assert [up(), up()] == [201, 400]
    monkeypatch.setattr(profiles.settings, "max_children_per_guardian", 1)
    assert client.post("/profiles", headers=h(parent), json={"display_name": "B", "dob": "2020-01-01", "sex": "male"}).status_code == 400


def test_ai_use_and_password_prompts_are_limited(client, monkeypatch, fake_ai):
    from app import limits

    parent = signup(client)
    kid = add_child(client, parent, 6)
    monkeypatch.setattr(limits.settings, "ai_requests_per_10_min", 2)
    codes = [client.post(f"/profiles/{kid}/visit-summary", headers=h(parent), json={}).status_code for _ in range(3)]
    assert codes == [200, 200, 429]
    wrong = {"current_password": "nope-nope", "new_password": "whatever123"}
    codes = [client.post("/auth/change-password", headers=h(parent), json=wrong).status_code for _ in range(9)]
    assert codes == [400] * 8 + [429]


def test_faked_forwarded_addresses_are_ignored(client, monkeypatch):
    from app import limits

    monkeypatch.setattr(limits.settings, "signups_per_hour", 2)
    make = lambda i, xff: client.post("/auth/signup", headers={"X-Forwarded-For": xff}, json={"email": f"xff{xff[:3]}{i}@example.com", "password": "password123", "full_name": "X"}).status_code  # noqa: E731
    assert [make(i, f"1.1.1.{i}") for i in range(3)] == [201, 201, 429]
    # Behind one proxy of ours, only the address that proxy added counts.
    monkeypatch.setattr(limits.settings, "trusted_proxies", 1)
    assert [make(i, f"9.9.9.{i}, 5.5.5.5") for i in range(3)] == [201, 201, 429]


def test_access_goes_only_to_confirmed_emails(client, db, monkeypatch):
    from app.routers import auth

    sent = []
    monkeypatch.setattr(auth.mail, "send", lambda to, subject, body: sent.append((to, body)))
    monkeypatch.setattr(auth.settings, "smtp_host", "smtp.example.com")
    parent, impostor = signup(client), signup(client)
    kid = add_child(client, parent, 6)
    invite = lambda: client.post(f"/profiles/{kid}/guardians", headers=h(parent), json={"email": impostor["email"]}).status_code  # noqa: E731
    assert client.get("/auth/me", headers=h(impostor)).json()["needs_email_check"] is True
    assert invite() == 409
    token = next(b for to, b in sent if to == impostor["email"]).split("#token=")[1].split()[0]
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401  # not a login
    assert client.post("/auth/verify-email", json={"token": impostor["Authorization"].split()[1]}).status_code == 400
    assert client.post("/auth/verify-email", json={"token": token}).status_code == 200
    assert db.query(User).filter_by(email=impostor["email"]).one().email_verified and invite() == 201


def test_reset_links_stay_out_of_logs_and_die_on_password_change(client, monkeypatch):
    from app.routers import auth

    sent = []
    monkeypatch.setattr(auth.mail, "send", lambda to, subject, body: sent.append(body))
    user = signup(client)
    codes = [client.post("/auth/forgot-password", json={"email": user["email"]}).status_code for _ in range(4)]
    assert codes == [200, 200, 200, 429]
    assert "/reset-password#token=" in sent[-1] and "?token=" not in sent[-1]
    token = sent[-1].split("#token=")[1].split()[0]
    client.post("/auth/change-password", headers=h(user), json={"current_password": "password123", "new_password": "newpassword1"})
    assert client.post("/auth/reset-password", json={"token": token, "new_password": "attacker123"}).status_code == 400
