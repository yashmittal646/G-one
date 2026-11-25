import os
import tempfile
from datetime import date
from pathlib import Path

_tmp = Path(tempfile.mkdtemp())
# Tests use a throwaway SQLite file by default; set TEST_DATABASE_URL to run them against Postgres
# (use an empty, disposable database - never the real one).
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL") or f"sqlite:///{(_tmp / 'test.db').as_posix()}"
os.environ["STORAGE_DIR"] = str(_tmp / "uploads")
os.environ["RUN_SCHEDULER"] = "false"
os.environ["AI_REQUESTS_PER_10_MIN"] = "100000"
os.environ["SIGNUPS_PER_HOUR"] = "100000"  # tests create hundreds of accounts
os.environ["JWT_SECRET"] = "test-secret-that-is-at-least-32-bytes-long"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.security import add_years  # noqa: E402


class FakeProvider:
    """Stands in for Ollama/Claude so tests run offline."""

    def __init__(self):
        self.last_system = None

    async def stream(self, system, messages, reminder=None):
        self.last_reminder = reminder
        self.last_system = system
        for word in ["Hello", " there"]:
            yield word

    async def json(self, system, prompt, schema, attachments=()):
        self.last_prompt = prompt
        if "questions_to_ask" in schema["properties"]:
            return {"summary": "Brief.", "relevant_history": ["x"], "questions_to_ask": ["q?"], "bring_along": ["reports"]}
        if "lab" in system.lower():
            return {
                "report_date": "10/01/2026",
                "results": [
                    {"test_name": "Hemoglobin", "value": 10.1, "unit": "g/dL", "reference_range": "11.5 - 15.5"},
                ],
            }
        return {"category": "none"}


class Client(TestClient):
    """Ticks the agreement boxes, so tests that aren't about them don't have to."""

    def request(self, method, url, **kw):
        body = kw.get("json")
        if isinstance(body, dict) and method.upper() == "POST":
            if url in ("/auth/signup", "/auth/claim"):
                kw["json"] = {"accept_terms": True, **body}
            elif url == "/profiles":
                kw["json"] = {"guardian_consent": True, **body}
        return super().request(method, url, **kw)


@pytest.fixture(scope="session")
def client():
    with Client(app) as c:
        yield c


@pytest.fixture(autouse=True)
def _fresh_limits():
    from app import limits

    limits._hits.clear()


@pytest.fixture
def fake_ai(monkeypatch):
    fake = FakeProvider()
    for module in ("app.routers.chat", "app.routers.summary", "app.ai.extraction", "app.ai.safety"):
        monkeypatch.setattr(f"{module}.get_provider", lambda: fake)
    return fake


@pytest.fixture
def db():
    with SessionLocal() as s:
        yield s


_counter = iter(range(10_000))


def signup(client, **extra) -> dict:
    n = next(_counter)
    r = client.post(
        "/auth/signup",
        json={"email": f"user{n}@example.com", "password": "password123", "full_name": f"User {n}", **extra},
    )
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}", "email": f"user{n}@example.com"}


def h(auth: dict) -> dict:
    return {"Authorization": auth["Authorization"]}


def years_ago(years: int, days_extra: int = 0) -> str:
    from datetime import timedelta

    return (add_years(date.today(), -years) - timedelta(days=days_extra)).isoformat()


def child_session(client, parent, child_id) -> dict:
    r = client.post(f"/profiles/{child_id}/child-session", headers=h(parent))
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def claim(client, parent, child_id) -> dict:
    code = client.post(f"/profiles/{child_id}/claim-code", headers=h(parent)).json()["code"]
    n = next(_counter)
    r = client.post("/auth/claim", json={"code": code, "email": f"teen{n}@example.com", "password": "password123"})
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}", "email": f"teen{n}@example.com"}


def add_guardian(client, guardian, other, child_id, **extra):
    r = client.post(f"/profiles/{child_id}/guardians", headers=h(guardian), json={"email": other["email"], **extra})
    assert r.status_code == 201, r.text
    invite = client.get("/invites", headers=h(other)).json()[-1]
    assert client.post(f"/invites/{invite['id']}/accept", headers=h(other)).status_code == 204


def add_child(client, parent, years: int, sex="female", name="Kid") -> str:
    r = client.post("/profiles", headers=h(parent), json={"display_name": name, "dob": years_ago(years, 10), "sex": sex})
    assert r.status_code == 201, r.text
    return r.json()["id"]
