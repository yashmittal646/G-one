from datetime import date, datetime, timedelta

import pytest

from app.ai.extraction import parse_printed_date, parse_range
from app.ai.prompts import topic_facts
from app.services.medications import allergy_conflicts, times_from_frequency
from tests.conftest import add_child, child_session, claim, h, signup, years_ago


@pytest.mark.parametrize(
    "frequency, times",
    [
        ("1-0-1", ["08:00", "21:00"]),
        ("1-1-1", ["08:00", "14:00", "21:00"]),
        ("0-0-1", ["21:00"]),
        ("BD", ["08:00", "20:00"]),
        ("TDS after food", ["08:00", "14:00", "20:00"]),
        ("HS", ["21:00"]),
        ("once daily", ["08:00"]),
        ("1-0-0 x 5 days", ["08:00"]),
        ("5 ml SOS (fever > 100F)", []),
        ("PRN", []),
        (None, ["08:00"]),
    ],
)
def test_frequency_parsing(frequency, times):
    assert times_from_frequency(frequency) == times


@pytest.mark.parametrize(
    "text, expected",
    [("11.5 - 15.5", (11.5, 15.5)), ("4,000-11,000", (4000, 11000)), ("< 200", (None, 200)), ("Up to 40", (None, 40)),
     ("> 60", (60, None)), ("1.5 to 4.5", (1.5, 4.5)), ("see note", (None, None)), (None, (None, None))],
)
def test_reference_range_parsing(text, expected):
    assert parse_range(text) == expected


def test_allergy_conflicts_in_free_text():
    assert allergy_conflicts(["Penicillin allergy"], ["Can I give her leftover Augmentin?"])
    assert allergy_conflicts(["Sulfa drugs"], ["is septran ok?"])
    assert not allergy_conflicts(["Penicillin allergy"], ["Can she have paracetamol?"])
    assert not allergy_conflicts(["Peanuts"], ["what about a peacock feather"])  # word-start match only


@pytest.mark.parametrize(
    "message, age, expect",
    [("my shorts were wet and sticky when i woke up", 12, "WET DREAM"),
     ("i woke up and my shorts were wet and sticky. is something wrong?", 12, "WET DREAM"),
     ("my socks got wet in the rain", 12, None),
     ("there is blood in my underwear", 11, "period"),
     ("there is blood in my underwear", 5, None),  # too young for the period fact
     ("i'm 15 and still haven't got my period", 15, "No period by age 15"),
     ("why do my knees hurt", 10, None)],
)
def test_topic_routing(message, age, expect):
    facts = " ".join(topic_facts(message, age))
    assert (expect in facts) if expect else facts == ""


@pytest.mark.parametrize(
    "text, expected",
    [("12/09/2026", date(2026, 9, 12)), ("20-10-2026", date(2026, 10, 20)), ("05 Mar 2025", date(2025, 3, 5)),
     ("2026-01-10", date(2026, 1, 10)), ("31/12/2099", None), ("garbage", None)],
)
def test_printed_date_parsing_is_day_first(text, expected):
    assert parse_printed_date(text) == expected


def test_prescription_to_doses_allergy_warning_and_adherence(client):
    parent = signup(client)
    kid = add_child(client, parent, 8)
    client.post(f"/profiles/{kid}/records", headers=h(parent), json={"kind": "allergy", "title": "Penicillin allergy"})

    today = date.today()
    rx = client.post(
        f"/profiles/{kid}/prescriptions",
        headers=h(parent),
        json={
            "prescribed_on": (today - timedelta(days=2)).isoformat(),
            "diagnosis": "Throat infection",
            "medications": [
                {"name": "Amoxicillin 250", "frequency": "1-0-1", "days": 5},
                {"name": "Paracetamol", "frequency": "SOS"},
            ],
        },
    ).json()
    assert any("Amoxicillin" in w for w in rx["warnings"])

    meds = client.post(f"/profiles/{kid}/prescriptions/{rx['id']}/medications", headers=h(parent), json={}).json()
    amox = next(m for m in meds if m["name"].startswith("Amoxicillin"))
    assert amox["times"] == ["08:00", "21:00"] and amox["end_on"] == (today + timedelta(days=2)).isoformat()

    # The child ticks off their own dose; parent sees it.
    child = child_session(client, parent, kid)
    r = client.post(
        f"/profiles/{kid}/medications/{amox['id']}/doses",
        headers=child,
        json={"scheduled_on": (today - timedelta(days=1)).isoformat(), "slot": "08:00", "status": "taken"},
    )
    assert r.status_code == 204
    adherence = {a["name"]: a for a in client.get(f"/profiles/{kid}/medications/adherence", headers=h(parent)).json()}
    a = adherence["Amoxicillin 250"]
    assert a["taken"] == 1 and a["missed"] >= 3  # day-2 x2, day-1 evening

    doses = client.get(f"/profiles/{kid}/doses", headers=h(parent)).json()
    assert {d["slot"] for d in doses if d["name"] == "Amoxicillin 250"} == {"08:00", "21:00"}

    # Stopping removes today's doses.
    client.post(f"/profiles/{kid}/medications/{amox['id']}/stop", headers=h(parent))
    assert not [d for d in client.get(f"/profiles/{kid}/doses", headers=h(parent)).json() if d["name"] == "Amoxicillin 250"]


def test_vitals_are_flagged(client):
    adult = signup(client, dob=years_ago(45), sex="male")
    me = client.get("/auth/me", headers=h(adult)).json()["own_profile_id"]
    now = datetime.now().isoformat()
    bp = client.post(f"/profiles/{me}/vitals", headers=h(adult), json={"kind": "blood_pressure", "value": 150, "value2": 95, "measured_at": now}).json()
    assert bp["flag"] == "high" and bp["unit"] == "mmHg"
    sugar = client.post(f"/profiles/{me}/vitals", headers=h(adult), json={"kind": "sugar_fasting", "value": 110, "measured_at": now}).json()
    assert sugar["flag"] == "elevated"
    assert client.post(f"/profiles/{me}/vitals", headers=h(adult), json={"kind": "blood_pressure", "value": 120, "measured_at": now}).status_code == 400
    assert len(client.get(f"/profiles/{me}/vitals", params={"kind": "blood_pressure"}, headers=h(adult)).json()) == 1


def test_family_history_brings_screening_forward(client):
    adult = signup(client, dob=years_ago(24), sex="female")
    me = client.get("/auth/me", headers=h(adult)).json()["own_profile_id"]
    keys = lambda: {a["rule_key"]: a for a in client.get(f"/profiles/{me}/appointments", headers=h(adult)).json()}  # noqa: E731
    assert "blood_sugar" not in keys()

    r = client.post(f"/profiles/{me}/family-history", headers=h(adult), json={"relation": "mother", "condition": "diabetes"})
    assert r.status_code == 201
    sugar = keys()["blood_sugar"]
    assert "family history of diabetes" in sugar["notes"]
    assert client.post(f"/profiles/{me}/family-history", headers=h(adult), json={"relation": "x", "condition": "nonsense"}).status_code == 400


def test_cycle_is_private_until_shared(client):
    parent = signup(client)
    kid = add_child(client, parent, 12)
    child = child_session(client, parent, kid)
    today = date.today()
    for days_ago in (58, 30, 2):
        start = today - timedelta(days=days_ago)
        client.post(f"/profiles/{kid}/cycle", headers=child, json={"start_on": start.isoformat(), "end_on": (start + timedelta(days=4)).isoformat(), "flow": "medium"})

    insights = client.get(f"/profiles/{kid}/cycle", headers=child).json()
    assert insights["average_cycle_days"] == 28.0 and insights["average_period_days"] == 5.0
    assert insights["next_period_on"] == (today + timedelta(days=26)).isoformat()

    assert client.get(f"/profiles/{kid}/cycle", headers=h(parent)).status_code == 403
    assert client.patch(f"/profiles/{kid}/privacy", headers=h(parent), json={"share_cycle_with_guardians": True}).status_code == 403

    client.patch(f"/profiles/{kid}/privacy", headers=child, json={"share_cycle_with_guardians": True})
    assert client.get(f"/profiles/{kid}/cycle", headers=h(parent)).status_code == 200
    assert client.post(f"/profiles/{kid}/cycle", headers=h(parent), json={"start_on": today.isoformat()}).status_code == 403


def test_mood_sharing_hides_notes_and_low_streak_suggests_help(client):
    parent = signup(client)
    kid = add_child(client, parent, 15)
    teen = claim(client, parent, kid)
    today = date.today()
    for i in range(6):
        client.put(f"/profiles/{kid}/mood", headers=h(teen), json={"logged_on": (today - timedelta(days=i)).isoformat(), "mood": 2, "note": "exams"})

    mine = client.get(f"/profiles/{kid}/mood", headers=h(teen)).json()
    assert mine["low_streak_days"] == 6 and "14416" in mine["suggestion"]
    assert mine["entries"][0]["note"] == "exams"

    assert client.get(f"/profiles/{kid}/mood", headers=h(parent)).status_code == 403
    client.patch(f"/profiles/{kid}/privacy", headers=h(teen), json={"share_mood_with_guardians": True})
    shared = client.get(f"/profiles/{kid}/mood", headers=h(parent)).json()
    assert shared["entries"][0]["note"] is None and "14416" not in shared["suggestion"]


def test_emergency_card_public_link(client):
    parent = signup(client)
    kid = add_child(client, parent, 5)
    client.patch(
        f"/profiles/{kid}",
        headers=h(parent),
        json={"blood_group": "O+", "emergency_contacts": [{"name": "Mum", "phone": "+91 98765 43210", "relation": "mother"}]},
    )
    client.post(f"/profiles/{kid}/records", headers=h(parent), json={"kind": "allergy", "title": "Peanuts"})
    link = client.post(f"/profiles/{kid}/emergency-link", headers=h(parent)).json()

    card = client.get(link["path"]).json()  # no auth
    assert card["blood_group"] == "O+" and card["allergies"] == ["Peanuts"]
    assert card["emergency_contacts"][0]["phone"] == "+91 98765 43210"

    client.delete(f"/profiles/{kid}/emergency-link", headers=h(parent))
    assert client.get(link["path"]).status_code == 404
    assert client.patch(f"/profiles/{kid}", headers=h(parent), json={"blood_group": "Z+"}).status_code == 422


def test_timeline_and_export(client, fake_ai):
    parent = signup(client)
    kid = add_child(client, parent, 3)
    client.post(f"/profiles/{kid}/prescriptions", headers=h(parent), json={"prescribed_on": "2026-02-01", "diagnosis": "Cold"})
    vax = client.get(f"/profiles/{kid}/vaccinations", headers=h(parent)).json()[0]
    client.post(f"/profiles/{kid}/vaccinations/{vax['id']}/given", headers=h(parent), json={"given_on": "2026-01-15"})

    kinds = [i["kind"] for i in client.get(f"/profiles/{kid}/timeline", headers=h(parent)).json()]
    assert kinds[:2] == ["prescription", "vaccination"]

    export = client.get(f"/profiles/{kid}/export", headers=h(parent)).json()
    assert len(export["prescriptions"]) == 1 and "conversations" not in export and "cycle" not in export
    assert "claim_code_hash" not in export["profile"]

    child = child_session(client, parent, kid)
    assert "conversations" in client.get(f"/profiles/{kid}/export", headers=child).json()

    brief = client.post(f"/profiles/{kid}/visit-summary", headers=h(parent), json={"reason": "cough"}).json()
    assert brief["questions_to_ask"] == ["q?"] and "Prescription 2026-02-01" in brief["facts"]
    assert "cough" in fake_ai.last_prompt
    # Gaps are stated explicitly so the model can't fill them with invented results.
    assert "Lab results: none recorded" in brief["facts"] and "Allergies: none recorded" in brief["facts"]
    assert "Vaccines (IAP schedule):" in brief["facts"] and "Upcoming appointment:" in brief["facts"]


def test_password_change_logs_out_other_sessions_and_login_is_throttled(client):
    user = signup(client)
    r = client.post("/auth/change-password", headers=h(user), json={"current_password": "password123", "new_password": "newpassword1"})
    assert r.status_code == 200
    assert client.get("/auth/me", headers=h(user)).status_code == 401
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {r.json()['access_token']}"}).status_code == 200

    for _ in range(5):
        assert client.post("/auth/login", json={"email": user["email"], "password": "wrong-pass"}).status_code == 401
    assert client.post("/auth/login", json={"email": user["email"], "password": "newpassword1"}).status_code == 429


def test_account_deletion_rules(client, fake_ai):
    parent = signup(client)
    kid = add_child(client, parent, 15)
    r = client.request("DELETE", "/auth/account", headers=h(parent), json={"password": "password123"})
    assert r.status_code == 409  # only guardian

    # A teen deleting their login: guardian keeps the records, the teen's private chats are erased.
    teen = claim(client, parent, kid)
    client.post(f"/profiles/{kid}/records", headers=h(parent), json={"kind": "illness", "title": "Flu"})
    conv = client.post(f"/profiles/{kid}/conversations", headers=h(teen)).json()
    client.post(f"/conversations/{conv['id']}/messages", headers=h(teen), json={"message": "hi"})
    assert client.request("DELETE", "/auth/account", headers=h(teen), json={"password": "password123"}).status_code == 204
    assert len(client.get(f"/profiles/{kid}/records", headers=h(parent)).json()) == 1
    assert client.get(f"/profiles/{kid}", headers=h(parent)).json()["has_own_login"] is False

    # Guardian deletes the child profile entirely.
    assert client.delete(f"/profiles/{kid}", headers=h(parent)).status_code == 204
    assert client.get(f"/profiles/{kid}", headers=h(parent)).status_code == 404
    assert client.request("DELETE", "/auth/account", headers=h(parent), json={"password": "password123"}).status_code == 204


@pytest.mark.parametrize(
    "raw, expected",
    [
        # What gemma actually returned in the e2e run: columns shifted one to the left.
        ({"name": "Tab Azithromycin 250 mg", "dose": "1-0-0", "frequency": "x 5 days", "days": 5},
         {"name": "Tab Azithromycin", "dose": "250 mg", "frequency": "1-0-0", "days": 5}),
        ({"name": "Tab Ferrous sulphate 100 mg", "dose": "0-1-0", "frequency": "x 30 days", "days": None},
         {"name": "Tab Ferrous sulphate", "dose": "100 mg", "frequency": "0-1-0", "days": 30}),
        # What it returned in the eval run: already right - must be left alone.
        ({"name": "Tab Azithromycin", "dose": "250 mg", "frequency": "1-0-0 x 5 days", "days": 5},
         {"name": "Tab Azithromycin", "dose": "250 mg", "frequency": "1-0-0", "days": 5}),
        ({"name": "Syp Paracetamol", "dose": "250mg/5ml", "frequency": "5 ml SOS (fever > 100F)", "days": None},
         {"name": "Syp Paracetamol", "dose": "250mg/5ml", "frequency": "5 ml SOS (fever > 100F)", "days": None}),
        ({"name": "Cetirizine", "dose": "BD", "frequency": None, "days": None},
         {"name": "Cetirizine", "dose": None, "frequency": "BD", "days": None}),
    ],
)
def test_normalize_prescription_medication(raw, expected):
    from app.ai.extraction import normalize_medication

    assert normalize_medication(raw) == expected


def test_timestamps_round_trip_with_timezone(client):
    """A reading taken at 00:43 IST must come back as the same instant (SQLite drops tzinfo)."""
    from datetime import datetime as dt

    adult = signup(client, dob=years_ago(40), sex="female")
    me = client.get("/auth/me", headers=h(adult)).json()["own_profile_id"]
    sent = "2026-10-25T00:43:00+05:30"
    client.post(f"/profiles/{me}/vitals", headers=h(adult), json={"kind": "heart_rate", "value": 72, "measured_at": sent})
    got = client.get(f"/profiles/{me}/vitals", headers=h(adult)).json()[0]["measured_at"]
    assert dt.fromisoformat(got) == dt.fromisoformat(sent)
    assert dt.fromisoformat(got).tzinfo is not None
