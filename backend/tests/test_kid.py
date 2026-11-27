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
    codes = [client.post("/auth/exit-kid-mode", headers=child, json={"password": f"x{i}"}).status_code for i in range(9)]
    assert codes[:8] == [403] * 8 and codes[8] == 429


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


def test_interests_dislikes_and_colour(client):
    parent = signup(client)
    kid = add_child(client, parent, 9)
    child = child_session(client, parent, kid)

    r = client.patch(f"/profiles/{kid}/preferences", headers=child,
                     json={"interests": ["space", "sports", "space"], "dislikes": ["bugs", "music"], "kid_color": "sky"})
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["interests"] == ["space", "sports"] and out["dislikes"] == ["bugs", "music"] and out["kid_color"] == "sky"

    # Loving something removes it from "not for me", and the other way round.
    out = client.patch(f"/profiles/{kid}/preferences", headers=child, json={"interests": ["music"]}).json()
    assert out["interests"] == ["music"] and out["dislikes"] == ["bugs"]
    out = client.patch(f"/profiles/{kid}/preferences", headers=child, json={"dislikes": ["music"]}).json()
    assert out["interests"] == [] and out["dislikes"] == ["music"]

    bad = [{"interests": ["knitting"]}, {"dislikes": ["mondays"]}, {"kid_color": "beige"}, {"interests": ["space"] * 6}]
    assert all(client.patch(f"/profiles/{kid}/preferences", headers=child, json=b).status_code == 422 for b in bad)


def test_lessons_fit_the_age(client):
    parent = signup(client)
    toddler = add_child(client, parent, 2)
    teen = add_child(client, parent, 15)
    t = {m["slug"]: m for m in client.get(f"/profiles/{toddler}/modules", headers=child_session(client, parent, toddler)).json()}
    assert {"where-is-my-nose", "feelings-faces", "wash-hands-song"} <= t.keys()
    assert t["where-is-my-nose"]["kind"] == "pointsay" and t["where-is-my-nose"]["activity"][0]["word"] == "nose"
    assert t["wash-hands-song"]["kind"] == "routine" and any(s.get("seconds") == 20 for s in t["wash-hands-song"]["activity"])
    assert all(m["kind"] != "read" for m in t.values())  # nothing to read for a 2-year-old
    teen_slugs = {m["title"] for m in client.get(f"/profiles/{teen}/modules", headers=h(parent)).json()}
    assert "Safe Touch, Unsafe Touch" not in teen_slugs and "Where's my nose?" not in teen_slugs


def test_word_of_the_day_follows_age_and_interests():
    from datetime import date

    from app.services.english import word_of_the_day

    even, odd = date(2026, 10, 27), date(2026, 10, 26)
    assert even.toordinal() % 2 == 0
    toddler = word_of_the_day("p", 2, set(), even)
    assert toddler.level == 0 and toddler.emoji  # a picture word
    space = word_of_the_day("p", 9, set(), even, ["space"])
    assert "space" in space.tags and space.level in (1, 2)
    assert word_of_the_day("p", 9, set(), odd, ["space"]).level == 2  # alternate days: a general word
    for d in range(30):  # never a word about something they dislike
        assert "animals" not in word_of_the_day("p", 3, set(), date(2026, 1, 1 + d % 28), [], ["animals"]).tags


def test_toddler_gets_picture_words_from_the_api(client):
    parent = signup(client)
    kid = add_child(client, parent, 2)
    e = client.get(f"/profiles/{kid}/english", headers=child_session(client, parent, kid)).json()
    assert e["today"]["level"] == 0 and e["today"]["emoji"]


def test_prompt_uses_likes_and_dislikes():
    from datetime import date

    p = Profile(id="x", display_name="Ravi", dob=date(2017, 1, 1), sex="male", interests=["sports", "space"], dislikes=["scary"])
    prompt = child_system_prompt(p, False, "why do I need water")
    assert "They love sports, especially cricket and football, space, planets and rockets" in prompt
    assert "They don't like scary stories or pictures" in prompt


def test_online_disclosures_always_get_the_online_steps():
    from datetime import date

    from app.ai.prompts import child_turn_reminder

    p = Profile(id="x", display_name="Kabir", dob=date(2014, 1, 1), sex="male")
    msg = "a man online keeps asking me to send him pictures and says its our secret"
    for category in ("abuse", "online_grooming"):
        r = child_turn_reminder(p, category, msg)
        assert "Please don't send any pictures. Stop replying, then block and report them." in r
    offline = child_turn_reminder(p, "abuse", "uncle hurts me at night")
    assert "block and report" not in offline and "It is not your fault" in offline


def test_word_of_the_day_does_not_repeat_within_a_few_days():
    from datetime import date, timedelta

    from app.services.english import REPEAT_GAP, word_of_the_day

    for age, loves in ((3, []), (7, ["space", "sports"]), (11, ["music"]), (15, [])):
        days = [word_of_the_day(f"kid{age}", age, set(), date(2026, 11, 1) + timedelta(days=d), loves).word for d in range(60)]
        for i in range(len(days)):
            assert days[i] not in days[max(0, i - REPEAT_GAP):i], (age, i, days[max(0, i - REPEAT_GAP):i + 1])
        assert len(set(days)) > 10  # and it really moves through the word list
