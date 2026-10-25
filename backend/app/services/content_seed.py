"""Starter learning modules for the child window.

Draft text: have a paediatrician / child-safety educator review before real use.
Modules unlock by age (and optionally sex or a recorded puberty milestone).
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ContentModule

MODULES: list[dict] = [
    {
        "slug": "my-body",
        "title": "My Amazing Body",
        "topic": "body",
        "min_age": 3,
        "max_age": 7,
        "body": (
            "Your body is amazing! You have eyes to see, ears to hear, a nose to smell and a heart that beats "
            "all day.\n\nEvery part of your body has a real name - even the parts covered by your underwear. "
            "Those are your **private parts**. Boys have a penis, girls have a vulva. It's okay to say these names!"
        ),
        "quiz": [
            {"q": "Which parts are private parts?", "options": ["Hands", "Parts covered by underwear", "Ears"], "answer": 1},
        ],
    },
    {
        "slug": "safe-touch",
        "title": "Safe Touch, Unsafe Touch",
        "topic": "safety",
        "min_age": 4,
        "max_age": 11,
        "body": (
            "**Safe touches** feel good and kind - a hug from Mummy, a high-five from a friend.\n\n"
            "**Unsafe touches** hurt or feel scary or confusing - like someone touching your private parts, "
            "or asking you to touch theirs.\n\n"
            "If a touch feels unsafe:\n1. Say **NO!** loudly\n2. **GO** away quickly\n3. **TELL** a grown-up you trust\n\n"
            "It is never your fault. You can call **1098** (Childline) any time - it's free."
        ),
        "quiz": [
            {"q": "Someone touches your private parts. What do you do?", "options": ["Keep it a secret", "Say No, Go, Tell", "Nothing"], "answer": 1},
            {"q": "Is it your fault if someone touches you in an unsafe way?", "options": ["Yes", "No, never"], "answer": 1},
        ],
    },
    {
        "slug": "clean-hands",
        "title": "Super Clean Hands",
        "topic": "hygiene",
        "min_age": 6,
        "max_age": 9,
        "body": "Germs are tiny bugs you can't see. Wash your hands with soap for 20 seconds - sing 'Happy Birthday' twice! - before eating and after using the toilet.",
        "quiz": [{"q": "How long should you wash your hands?", "options": ["2 seconds", "20 seconds"], "answer": 1}],
    },
    {
        "slug": "big-feelings",
        "title": "Big Feelings",
        "topic": "feelings",
        "min_age": 5,
        "max_age": 12,
        "body": "Happy, sad, angry, scared - all feelings are okay. When a feeling gets really big, try taking 5 slow breaths and telling someone how you feel.",
        "quiz": [],
    },
    {
        "slug": "secrets-vs-surprises",
        "title": "Secrets vs Surprises",
        "topic": "safety",
        "min_age": 6,
        "max_age": 12,
        "body": (
            "A **surprise** is fun and gets told soon - like a birthday present.\n\n"
            "A **secret** that makes you feel worried or uncomfortable is NOT okay to keep, even if someone "
            "says you'll get in trouble. Always tell a trusted adult."
        ),
        "quiz": [{"q": "Someone says 'don't tell anyone, it's our secret' and you feel scared. Should you tell?", "options": ["Yes", "No"], "answer": 0}],
    },
    {
        "slug": "healthy-plate",
        "title": "My Healthy Plate",
        "topic": "nutrition",
        "min_age": 6,
        "max_age": 13,
        "body": "Half your plate: vegetables and fruit. A quarter: roti, rice or grains. A quarter: dal, paneer, eggs or other protein. Drink water, not too many sugary drinks.",
        "quiz": [],
    },
    {
        "slug": "online-safety",
        "title": "Staying Safe Online",
        "topic": "safety",
        "min_age": 9,
        "max_age": None,
        "body": "Never share your address, school or photos with people you only know online. If someone online asks for pictures of your body or makes you uncomfortable, block them and tell a trusted adult.",
        "quiz": [],
    },
    {
        "slug": "puberty-intro",
        "title": "Growing Up: What Is Puberty?",
        "topic": "puberty",
        "min_age": 9,
        "max_age": None,
        "body": (
            "Puberty is when your body starts changing from a child's body to an adult's body. It usually "
            "starts between 8-13 for girls and 9-14 for boys - everyone has their own timing.\n\n"
            "You might notice: growing taller quickly, new hair under your arms and around private parts, "
            "pimples, sweating more, and new feelings. All of this is normal!"
        ),
        "quiz": [{"q": "Does everyone start puberty at the same age?", "options": ["Yes", "No"], "answer": 1}],
    },
    {
        "slug": "periods-basics",
        "title": "Understanding Periods",
        "topic": "puberty",
        "min_age": 9,
        "max_age": None,
        "body": (
            "During puberty, girls start having a **period** about once a month: a little blood comes out of the "
            "vagina for 3-7 days. It's a healthy sign that the body is growing up.\n\nPads, tampons and menstrual "
            "cups can be used. Everyone - boys too - should know about periods so no one feels embarrassed."
        ),
        "quiz": [],
    },
    {
        "slug": "voice-and-changes",
        "title": "Voice, Hair and Other Changes",
        "topic": "puberty",
        "min_age": 10,
        "max_age": None,
        "sex": "male",
        "body": "Your voice may crack and get deeper, facial hair starts to grow, and you may have wet dreams. These are all normal parts of growing up.",
        "quiz": [],
    },
    {
        "slug": "first-period-kit",
        "title": "Your Period Kit",
        "topic": "puberty",
        "min_age": 8,
        "max_age": None,
        "sex": "female",
        "requires_milestone": "onset",
        "body": "Keep a small pouch in your school bag: 2 pads, a spare pair of underwear, and wipes. Track your period dates so you know when to expect the next one. Tell a parent if cramps are very painful.",
        "quiz": [],
    },
    {
        "slug": "puberty-hygiene",
        "title": "Staying Fresh",
        "topic": "hygiene",
        "min_age": 10,
        "max_age": None,
        "requires_milestone": "onset",
        "body": "Bathe daily, use deodorant, wash your face twice a day to help with pimples, and change into clean underwear every day.",
        "quiz": [],
    },
    {
        "slug": "consent",
        "title": "Consent and Boundaries",
        "topic": "safety",
        "min_age": 12,
        "max_age": None,
        "body": "Consent means freely saying yes. You can say no to any touch, any time, even with friends or family - and you should respect others' 'no' too.",
        "quiz": [],
    },
    {
        "slug": "mental-health",
        "title": "Looking After Your Mind",
        "topic": "feelings",
        "min_age": 13,
        "max_age": None,
        "body": "Stress, exams and changes can feel heavy. Sleep, exercise and talking help. If you feel low for weeks, talk to someone you trust or call Tele-MANAS on **14416** (free, 24x7).",
        "quiz": [],
    },
]


# Play-together activities for toddlers and preschoolers: no reading, a grown-up alongside.
ACTIVITIES: list[dict] = [
    {
        "slug": "where-is-my-nose",
        "title": "Where's my nose?",
        "topic": "body",
        "min_age": 1,
        "max_age": 4,
        "kind": "pointsay",
        "body": "Tap a picture and say it together. Then find it on your body!",
        "activity": [
            {"emoji": "👃", "word": "nose", "say": "Nose! Where is your nose? Touch your nose!"},
            {"emoji": "👀", "word": "eyes", "say": "Eyes! Blink, blink. Can you find your eyes?"},
            {"emoji": "👂", "word": "ears", "say": "Ears! Ears help us hear. Wiggle your ears!"},
            {"emoji": "👄", "word": "mouth", "say": "Mouth! Open your mouth wide. Ahhh!"},
            {"emoji": "👐", "word": "hands", "say": "Hands! Clap, clap, clap your hands!"},
            {"emoji": "🦶", "word": "feet", "say": "Feet! Stamp, stamp, stamp your feet!"},
        ],
    },
    {
        "slug": "feelings-faces",
        "title": "Feelings faces",
        "topic": "feelings",
        "min_age": 1,
        "max_age": 5,
        "kind": "pointsay",
        "body": "Every feeling is okay. Tap a face and make it together.",
        "activity": [
            {"emoji": "😄", "word": "happy", "say": "Happy! Show me your big happy smile!"},
            {"emoji": "😢", "word": "sad", "say": "Sad. When we feel sad, a cuddle can help."},
            {"emoji": "😠", "word": "angry", "say": "Angry. When we feel angry, we take a big breath. In, and out."},
            {"emoji": "😨", "word": "scared", "say": "Scared. When we feel scared, we hold a grown-up's hand."},
            {"emoji": "😴", "word": "sleepy", "say": "Sleepy. Yawn! Time for a rest."},
            {"emoji": "🤪", "word": "silly", "say": "Silly! Make your silliest face!"},
        ],
    },
    {
        "slug": "yummy-colours",
        "title": "Yummy colours",
        "topic": "nutrition",
        "min_age": 2,
        "max_age": 5,
        "kind": "pointsay",
        "body": "Foods come in lots of colours. Tap one and say it!",
        "activity": [
            {"emoji": "🍎", "word": "apple", "say": "Apple! A red, crunchy apple."},
            {"emoji": "🍌", "word": "banana", "say": "Banana! Yellow and soft. Peel, peel, peel!"},
            {"emoji": "🥕", "word": "carrot", "say": "Carrot! Orange and crunchy. Munch, munch!"},
            {"emoji": "🥦", "word": "broccoli", "say": "Broccoli! It looks like a little green tree."},
            {"emoji": "🍇", "word": "grapes", "say": "Grapes! Small and purple. Pop!"},
            {"emoji": "🥛", "word": "milk", "say": "Milk! Milk helps make strong teeth and bones."},
        ],
    },
    {
        "slug": "wash-hands-song",
        "title": "Bubbly hand wash",
        "topic": "hygiene",
        "min_age": 2,
        "max_age": 5,
        "kind": "routine",
        "body": "Wash hands together, step by step. The bubbles take away the germs!",
        "activity": [
            {"emoji": "💧", "text": "Wet your hands", "say": "First, wet your hands with water."},
            {"emoji": "🧼", "text": "Soap, soap, soap!", "say": "Now some soap. Squish!"},
            {"emoji": "👐", "text": "Rub, rub, rub", "say": "Rub your hands. Fronts, backs, and between your fingers. Let's count together!", "seconds": 20},
            {"emoji": "🚿", "text": "Rinse the bubbles", "say": "Rinse the bubbles away. Bye bye germs!"},
            {"emoji": "🧻", "text": "Dry your hands", "say": "Dry your hands with a towel. All clean! Well done!"},
        ],
    },
    {
        "slug": "brush-teeth",
        "title": "Brushy brushy teeth",
        "topic": "hygiene",
        "min_age": 2,
        "max_age": 6,
        "kind": "routine",
        "body": "Two minutes of brushing keeps teeth strong. A grown-up helps!",
        "activity": [
            {"emoji": "🪥", "text": "A tiny bit of toothpaste", "say": "A tiny bit of toothpaste, as small as a pea."},
            {"emoji": "⬆️", "text": "Brush the top teeth", "say": "Brush your top teeth. Little circles, round and round!", "seconds": 60},
            {"emoji": "⬇️", "text": "Brush the bottom teeth", "say": "Now the bottom teeth. Round and round!", "seconds": 60},
            {"emoji": "💦", "text": "Spit it out", "say": "Spit it out. Sparkly teeth! Great job!"},
        ],
    },
    {
        "slug": "bedtime-routine",
        "title": "Sleepy time",
        "topic": "sleep",
        "min_age": 2,
        "max_age": 6,
        "kind": "routine",
        "body": "Doing the same things every night helps your body get ready for sleep.",
        "activity": [
            {"emoji": "🛁", "text": "Bath or wash", "say": "Bath time, or a warm wash."},
            {"emoji": "👕", "text": "Pyjamas on", "say": "Put on your cosy pyjamas."},
            {"emoji": "🪥", "text": "Brush teeth", "say": "Brush your teeth."},
            {"emoji": "📖", "text": "Story time", "say": "Choose a story to read together."},
            {"emoji": "🤗", "text": "Cuddle", "say": "A big cuddle."},
            {"emoji": "🌙", "text": "Lights off, sleep tight", "say": "Lights off. Good night, sleep tight!"},
        ],
    },
]


def seed_content(db: Session) -> None:
    """Adds new modules and keeps existing ones in step with the text here (ages, wording, activities)."""
    existing = {m.slug: m for m in db.scalars(select(ContentModule))}
    for spec in [*MODULES, *ACTIVITIES]:
        row = existing.get(spec["slug"])
        if row is None:
            db.add(ContentModule(**spec))
            continue
        for k, v in {"max_age": None, "sex": None, "requires_milestone": None, "kind": "read", "activity": [], "quiz": [], **spec}.items():
            if getattr(row, k) != v:
                setattr(row, k, v)
    db.commit()
