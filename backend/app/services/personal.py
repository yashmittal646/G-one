"""What a child can pick to make the child window theirs. Keys are stored on the profile; the frontend has the
pictures and labels. The descriptions here are what the AI is told."""

INTERESTS: dict[str, str] = {
    "animals": "animals and pets",
    "space": "space, planets and rockets",
    "dinosaurs": "dinosaurs",
    "vehicles": "cars, trains and things that go",
    "sports": "sports, especially cricket and football",
    "music": "music and singing",
    "dance": "dancing",
    "art": "drawing, painting and making things",
    "nature": "plants, trees and being outdoors",
    "ocean": "the sea and sea creatures",
    "cooking": "cooking and food",
    "stories": "stories and books",
    "science": "science and experiments",
    "gaming": "video games",
}

# Things a child can say they don't like, besides any interest above ("not into sports").
DISLIKES: dict[str, str] = {
    "scary": "scary stories or pictures",
    "bugs": "bugs and creepy-crawlies",
    "loud": "loud sounds",
    "needles": "talking about needles and injections",
}

COLORS = ("tomato", "sunflower", "grass", "sky", "grape", "bubblegum", "teal", "midnight")

MAX_INTERESTS = 5


def describe_dislike(key: str) -> str:
    return DISLIKES.get(key) or INTERESTS.get(key, key)
