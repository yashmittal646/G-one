from datetime import date

from app.models import Notification
from app.services.jobs import run_daily
from tests.conftest import add_child, h, signup, years_ago


def test_report_upload_extract_confirm_and_graph(client, fake_ai):
    parent = signup(client)
    kid = add_child(client, parent, 6)

    r = client.post(
        f"/profiles/{kid}/documents",
        headers=h(parent),
        data={"kind": "report", "title": "CBC Jan"},
        files={"file": ("cbc.png", b"\x89PNG\r\n\x1a\n fake", "image/png")},
    )
    assert r.status_code == 201, r.text
    doc_id = r.json()["id"]

    extracted = client.post(f"/profiles/{kid}/documents/{doc_id}/extract", headers=h(parent)).json()
    lab = extracted["results"][0]
    assert lab["confirmed"] is False and lab["flag"] == "low"

    # Unconfirmed values don't show in graphs yet.
    assert client.get(f"/profiles/{kid}/labs/series", params={"test": "Hemoglobin"}, headers=h(parent)).status_code == 404
    client.post(f"/profiles/{kid}/labs/confirm", headers=h(parent), json={"ids": [lab["id"]]})
    client.post(
        f"/profiles/{kid}/labs",
        headers=h(parent),
        json={"test_name": "Hemoglobin", "value": 12.4, "unit": "g/dL", "ref_low": 11.5, "ref_high": 15.5, "taken_on": "2026-06-01"},
    )

    series = client.get(f"/profiles/{kid}/labs/series", params={"test": "Hemoglobin"}, headers=h(parent)).json()
    assert [p["value"] for p in series["points"]] == [10.1, 12.4]
    assert [p["flag"] for p in series["points"]] == ["low", None]

    file = client.get(f"/profiles/{kid}/documents/{doc_id}/file", headers=h(parent))
    assert file.content == b"\x89PNG\r\n\x1a\n fake"


def test_upload_rejects_unknown_types(client):
    parent = signup(client)
    kid = add_child(client, parent, 6)
    r = client.post(
        f"/profiles/{kid}/documents",
        headers=h(parent),
        data={"kind": "report", "title": "x"},
        files={"file": ("x.exe", b"MZ", "application/octet-stream")},
    )
    assert r.status_code == 415


def test_puberty_onset_unlocks_modules_and_guardian_sees_summary_only(client):
    parent = signup(client)
    kid = add_child(client, parent, 11, sex="female")
    child = {"Authorization": "Bearer " + client.post(f"/profiles/{kid}/child-session", headers=h(parent)).json()["access_token"]}

    slugs = {m["slug"] for m in client.get(f"/profiles/{kid}/modules", headers=child).json()}
    assert "puberty-intro" in slugs and "first-period-kit" not in slugs and "my-body" not in slugs

    client.post(f"/profiles/{kid}/puberty", headers=h(parent), json={"milestone": "onset", "occurred_on": "2026-05-01"})
    modules = client.get(f"/profiles/{kid}/modules", headers=child).json()
    assert "first-period-kit" in {m["slug"] for m in modules}

    client.post(f"/profiles/{kid}/modules/{modules[0]['id']}/progress", headers=child, json={"status": "completed"})
    summary = client.get(f"/profiles/{kid}/modules", headers=h(parent)).json()
    assert "body" not in summary[0] and summary[0]["status"] == "completed"


def test_recurring_appointment_reschedules_when_done(client):
    adult = signup(client, dob=years_ago(35), sex="male")
    me = client.get("/profiles", headers=h(adult)).json()[0]
    appts = client.get(f"/profiles/{me['id']}/appointments", headers=h(adult)).json()
    physical = next(a for a in appts if a["rule_key"] == "adult_physical")
    assert not any(a["rule_key"] == "pap" for a in appts)  # sex-specific rule skipped

    client.patch(f"/profiles/{me['id']}/appointments/{physical['id']}", headers=h(adult), json={"status": "done"})
    upcoming = client.get(f"/profiles/{me['id']}/appointments", params={"state": "upcoming"}, headers=h(adult)).json()
    nxt = next(a for a in upcoming if a["rule_key"] == "adult_physical")
    assert date.fromisoformat(nxt["due_on"]) > date.fromisoformat(physical["due_on"])


def test_daily_job_notifies_guardians(client, db):
    parent = signup(client)
    kid = add_child(client, parent, 0)
    run_daily()
    run_daily()  # idempotent
    notes = client.get("/notifications", headers=h(parent)).json()
    assert any(n["kind"] == "vaccine" for n in notes)
    assert len(notes) == len({n["message"] for n in notes})
    assert db.query(Notification).filter_by(profile_id=kid).count() >= 1


def test_existing_child_vaccines_up_to_date_by_default(client):
    parent = signup(client)
    kid = add_child(client, parent, 9)  # vaccines_up_to_date defaults to True
    statuses = {v["status"] for v in client.get(f"/profiles/{kid}/vaccinations", headers=h(parent)).json()}
    assert "overdue" not in statuses and "done_before" in statuses
    card = next(c for c in client.get("/dashboard", headers=h(parent)).json()["profiles"] if c["profile"]["id"] == kid)
    assert card["vaccines_due"] < 5  # only genuinely upcoming doses (e.g. HPV at 9)

    # Parent says they're NOT up to date: past doses show as overdue so they can be caught up.
    r = client.post("/profiles", headers=h(parent), json={"display_name": "B", "dob": years_ago(9, 10), "sex": "male", "vaccines_up_to_date": False})
    statuses = [v["status"] for v in client.get(f"/profiles/{r.json()['id']}/vaccinations", headers=h(parent)).json()]
    assert statuses.count("overdue") > 20

    # Recording a real date replaces "done before joining".
    v = next(v for v in client.get(f"/profiles/{kid}/vaccinations", headers=h(parent)).json() if v["status"] == "done_before")
    r = client.post(f"/profiles/{kid}/vaccinations/{v['id']}/given", headers=h(parent), json={"given_on": "2018-03-01"})
    assert r.json()["status"] == "given" and r.json()["done_before_joining"] is False


def test_vaccine_plan_date_and_catch_up(client):
    parent = signup(client)
    r = client.post("/profiles", headers=h(parent), json={"display_name": "B", "dob": years_ago(2, 10), "sex": "male", "vaccines_up_to_date": False})
    kid = r.json()["id"]
    vax = client.get(f"/profiles/{kid}/vaccinations", headers=h(parent)).json()
    overdue = [v for v in vax if v["status"] == "overdue"]
    assert len(overdue) > 20

    moved = client.patch(f"/profiles/{kid}/vaccinations/{overdue[0]['id']}", headers=h(parent), json={"due_on": "2099-01-01"}).json()
    assert moved["due_on"] == "2099-01-01" and moved["status"] == "upcoming"

    after = client.post(f"/profiles/{kid}/vaccinations/catch-up", headers=h(parent)).json()
    assert not [v for v in after if v["status"] == "overdue"]
    assert sum(v["status"] == "done_before" for v in after) == len(overdue) - 1
