"""Builds src/i18n/<lang>.json from the translation tables (t1.py, t2.py, …).

    python scripts/i18n/build.py

Each table row is: English | Hindi | Bengali | Tamil | Telugu | Kannada. {0}, {1} stand for a name or number that
is kept as it is. Rows starting with _ are section markers.
"""

import importlib.util
import json
from pathlib import Path

HERE = Path(__file__).parent
LANGS = ["hi", "bn", "ta", "te", "kn"]
out = {k: {} for k in LANGS}
problems = []
for f in sorted(HERE.glob("t*.py")):
    spec = importlib.util.spec_from_file_location(f.stem, f)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    for n, line in enumerate(mod.ROWS.strip().splitlines(), 1):
        if not line.strip() or line.startswith("_"):
            continue
        parts = line.split("|")
        if len(parts) != 6:
            problems.append(f"{f.name}:{n}: {len(parts)} columns: {line[:60]}")
            continue
        en, *tr = parts
        for lang, text in zip(LANGS, tr):
            if en.count("{") != text.count("{"):
                problems.append(f"{f.name}:{n} {lang}: placeholders differ: {en[:40]}")
            out[lang][en] = text
for lang, d in out.items():
    (HERE.parent.parent / "src" / "i18n" / f"{lang}.json").write_text(json.dumps(d, ensure_ascii=False, indent=0, sort_keys=True) + "\n", encoding="utf-8")
print(f"{len(out['hi'])} entries per language")
for p in problems:
    print("PROBLEM", p)
