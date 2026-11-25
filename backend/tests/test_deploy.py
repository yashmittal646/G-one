"""What only matters once the site is public: files, the single-process server, limits, voice opt-in."""

import pytest
from fastapi.testclient import TestClient

from app.services import storage
from tests.conftest import add_child, child_session, h, signup

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 32


def _upload(client, parent, kid, data, name="blood report.png", content_type="image/png"):
    return client.post(f"/profiles/{kid}/documents", headers=h(parent), files={"file": (name, data, content_type)},
                       data={"kind": "report", "title": "CBC"})


@pytest.mark.parametrize("where", ["local", "database"])
def test_uploads_round_trip_and_are_deleted(client, monkeypatch, where):
    monkeypatch.setattr(storage.settings, "file_storage", where)
    parent = signup(client)
    kid = add_child(client, parent, 5)
    doc = _upload(client, parent, kid, PNG, name="रिपोर्ट.png").json()
    r = client.get(f"/profiles/{kid}/documents/{doc['id']}/file", headers=h(parent))
    assert r.content == PNG and r.headers["content-type"] == "image/png"
    assert client.delete(f"/profiles/{kid}/documents/{doc['id']}", headers=h(parent)).status_code == 204
    # Deleting a profile takes its stored files with it.
    _upload(client, parent, kid, PNG)
    assert client.delete(f"/profiles/{kid}", headers=h(parent)).status_code == 204


def test_fake_and_missing_files_are_explained(client, monkeypatch):
    parent = signup(client)
    kid = add_child(client, parent, 5)
    assert _upload(client, parent, kid, b"<script>alert(1)</script>").status_code == 415
    doc = _upload(client, parent, kid, PNG).json()
    monkeypatch.setattr(storage, "load", lambda key: (_ for _ in ()).throw(storage.FileMissing(key)))
    assert client.get(f"/profiles/{kid}/documents/{doc['id']}/file", headers=h(parent)).status_code == 404


def test_login_guesses_are_capped_per_account_from_any_address(client):
    user = signup(client)
    bad = {"email": user["email"], "password": "wrong-password"}
    from app.routers import auth

    codes = []
    for _ in range(21):
        # pretend each guess comes from a new address: clear only the per-address counter
        for k in [k for k in auth._failures if k.startswith(user["email"])]:
            del auth._failures[k]
        codes.append(client.post("/auth/login", json=bad).status_code)
    assert codes[:20] == [401] * 20 and codes[20] == 429


def test_only_grown_ups_turn_voice_on(client):
    parent = signup(client)
    kid = add_child(client, parent, 5)
    child = child_session(client, parent, kid)
    assert client.get(f"/profiles/{kid}", headers=child).json()["voice_input"] is False
    assert client.patch(f"/profiles/{kid}/preferences", headers=child, json={"voice_input": True}).status_code == 403
    assert client.patch(f"/profiles/{kid}/preferences", headers=h(parent), json={"voice_input": True}).json()["voice_input"] is True


def test_one_process_serves_site_and_api(client, tmp_path, monkeypatch):
    from app import server

    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<meta content='%PUBLIC_URL%/og.png'><div id=root></div>", encoding="utf-8")
    (tmp_path / "assets" / "app-abc.js").write_text("console.log(1)" * 200, encoding="utf-8")
    monkeypatch.setattr(server, "DIST", tmp_path)
    site = TestClient(server.server)

    page = site.get("/app/p/123/records")  # any app address gets the app
    assert page.status_code == 200 and "id=root" in page.text and "%PUBLIC_URL%" not in page.text
    assert page.headers["cache-control"] == "no-cache" and "script-src 'self'" in page.headers["content-security-policy"]
    js = site.get("/assets/app-abc.js")
    assert "immutable" in js.headers["cache-control"] and js.headers.get("content-encoding") == "gzip"
    assert site.get("/assets/gone.js").status_code == 404
    assert site.get("/..%2f..%2fapp/config.py").text.count("jwt_secret") == 0

    assert site.get("/health/ready").json() == {"status": "ok"}
    r = site.get("/api/auth/me")
    assert r.status_code in (401, 403) and r.json()["detail"] and r.headers["cache-control"] == "no-store"
    assert site.get("/api/nope").status_code == 404


def test_unexpected_errors_hide_details(client, monkeypatch):
    from app.main import app
    from app.routers import home

    def boom(*a, **k):
        raise RuntimeError("secret internals")

    user = signup(client)
    monkeypatch.setattr(home, "select", boom)
    quiet = TestClient(app, raise_server_exceptions=False)
    r = quiet.get("/notifications", headers=h(user))
    assert r.status_code == 500 and "secret" not in r.text and "went wrong" in r.json()["detail"]
