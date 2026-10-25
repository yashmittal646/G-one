"""Child window: buddy and language preferences, English learning, leaving kid mode."""

from app.ai.prompts import child_system_prompt
from app.models import Profile
from app.services.english import WORDS, level_for_age, streak
from tests.conftest import add_child, child_session, claim, h, signup


def test_child_picks_buddy_and_guardian_sets_language(client):
    parent = signup(client)
    kid = add_child(client, parent, 8)
    child = child_session(client, parent, kid)

    r = client.patch(f"/profiles/{kid}/preferences", headers=child, json={"mascot": "panda"})
    assert r.status_code == 200 and r.json()["mascot"] == "panda"
    assert client.patch(f"/profiles/{kid}/preferences", headers=child, json={"mascot": "dragon-king"}).status_code == 422

    r = client.patch(f"/profiles/{kid}/preferences", headers=h(parent), json={"home_language": "kn"})
    assert r.status_code == 200 and r.json()["home_language"] == "kn"
    assert client.patch(f"/profiles/{kid}/preferences", headers=h(parent), json={"home_language": "xx"}).status_code == 422

    stranger = signup(client)
    assert client.patch(f"/profiles/{kid}/preferences", headers=h(stranger), json={"mascot": "owl"}).status_code == 404


def test_language_can_be_chosen_when_adding_a_child(client):
    parent = signup(client)
    r = client.post("/profiles", headers=h(parent), json={"display_name": "Ira", "dob": "2018-05-01", "sex": "female", "home_language": "hi"})
    assert r.status_code == 201 and r.json()["home_language"] == "hi"


def test_word_of_the_day_translation_learning_and_streak(client):
    parent = signup(client)
    kid = add_child(client, parent, 6)
    client.patch(f"/profiles/{kid}/preferences", headers=h(parent), json={"home_language": "hi"})
    child = child_session(client, parent, kid)

    e = client.get(f"/profiles/{kid}/english", headers=child).json()
    assert e["language_name"] == "Hindi" and e["speech_locale"] == "hi-IN"
    assert e["today"]["level"] == 1 and e["today"]["translation"]  # a Hindi meaning for a little one's word
    assert e["streak"] == 0 and not e["today_learned"]
    assert any(g["word"] == "germs" and g["translation"] == "कीटाणु" for g in e["glossary"])

    word = e["today"]["word"]
    assert client.post(f"/profiles/{kid}/english/learned", headers=child, json={"word": word}).status_code == 204
    assert client.post(f"/profiles/{kid}/english/learned", headers=child, json={"word": word}).status_code == 204  # idempotent
    assert client.post(f"/profiles/{kid}/english/learned", headers=child, json={"word": "xylophone"}).status_code == 404

    e2 = client.get(f"/profiles/{kid}/english", headers=child).json()
    assert e2["today"]["word"] == word and e2["today_learned"]  # same word all day
    assert e2["streak"] == 1 and [w["word"] for w in e2["learned"]] == [word]

    # Guardians can see progress but not tick words off for the child.
    assert client.get(f"/profiles/{kid}/english", headers=h(parent)).status_code == 200
    assert client.post(f"/profiles/{kid}/english/learned", headers=h(parent), json={"word": "sad"}).status_code == 403


def test_english_first_children_get_no_translation(client):
    parent = signup(client)
    kid = add_child(client, parent, 10)
    e = client.get(f"/profiles/{kid}/english", headers=child_session(client, parent, kid)).json()
    assert e["home_language"] == "en" and e["today"]["translation"] is None and e["today"]["level"] == 2


def test_streak_and_levels():
    from datetime import date, timedelta

    today = date(2026, 10, 25)
    assert streak({today, today - timedelta(days=1), today - timedelta(days=3)}, today) == 2
    assert streak({today - timedelta(days=1)}, today) == 1  # not broken until the day is over
    assert streak({today - timedelta(days=2)}, today) == 0
    assert (level_for_age(5), level_for_age(10), level_for_age(15)) == (1, 2, 3)
    # Every word has all five translations.
    assert all(len(w.tr) == 5 and all(w.tr.values()) for w in WORDS)


def test_exit_kid_mode_needs_the_grown_ups_password(client):
    parent = signup(client)
    kid = add_child(client, parent, 7)
    child = child_session(client, parent, kid)

    r = client.post("/auth/exit-kid-mode", headers=child, json={"password": "guess"})
    assert r.status_code == 403  # not 401, which would sign the child out
    r = client.post("/auth/exit-kid-mode", headers=child, json={"password": "password123"})
    assert r.status_code == 200
    back = {"Authorization": f"Bearer {r.json()['access_token']}"}
    assert client.get("/auth/me", headers=back).json()["email"] == parent["email"]

    assert client.post("/auth/exit-kid-mode", headers=h(parent), json={"password": "password123"}).status_code == 400


def test_exit_kid_mode_is_throttled(client):
    parent = signup(client)
    kid = add_child(client, parent, 7)
    child = child_session(client, parent, kid)
    codes = [client.post("/auth/exit-kid-mode", headers=child, json={"password": f"x{i}"}).status_code for i in range(6)]
    assert codes[:5] == [403] * 5 and codes[5] == 429


def test_teen_with_own_login_can_set_buddy(client):
    parent = signup(client)
    kid = add_child(client, parent, 15)
    teen = claim(client, parent, kid)
    r = client.patch(f"/profiles/{kid}/preferences", headers=h(teen), json={"mascot": "moon"})
    assert r.status_code == 200 and r.json()["mascot"] == "moon"


def test_body_facts_only_when_the_question_is_about_bodies():
    from datetime import date

    p = Profile(id="x", display_name="Ravi", dob=date(2018, 1, 1), sex="male")
    assert "vulva" not in child_system_prompt(p, False, "What are germs?")
    assert "vulva" in child_system_prompt(p, False, "what is a safe touch?")
    assert "vulva" in child_system_prompt(p, False, "where do babies come from")
    assert "vulva" in child_system_prompt(p, False)  # no topic given: everything, as before


def test_child_prompt_supports_english_learners():
    from datetime import date

    p = Profile(id="x", display_name="Ravi", dob=date(2018, 1, 1), sex="male", mascot="fox", home_language="kn")
    prompt = child_system_prompt(p, False)
    assert "Kannada at home" in prompt and "Write only in English" in prompt and "friendly fox" in prompt
    p.home_language = "en"
    assert "learning English" not in child_system_prompt(p, False)
