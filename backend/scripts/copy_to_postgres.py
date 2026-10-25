"""One-time copy of the local SQLite database into the cloud Postgres set in DATABASE_URL.

    .venv\\Scripts\\python -m scripts.copy_to_postgres                 # copies data/app.db
    .venv\\Scripts\\python -m scripts.copy_to_postgres path\\to\\other.db

Safe by default: creates/updates the schema first, refuses to run if the target already has data,
copies parent tables before children, then checks every table's row count matches.
"""

import sys
from pathlib import Path

from sqlalchemy import create_engine, func, select

from app import models  # noqa: F401  (registers tables)
from app.config import BASE_DIR
from app.database import Base, engine as target, is_sqlite
from app.migrate import upgrade_db

BATCH = 500
SEEDED = ("content_modules",)  # reference data the app creates by itself on startup


def main() -> int:
    source_path = Path(sys.argv[1]) if len(sys.argv) > 1 else BASE_DIR / "data" / "app.db"
    if is_sqlite:
        print("DATABASE_URL still points at SQLite. Put the Neon connection string in backend/.env first.")
        return 1
    if not source_path.exists():
        print(f"No local database at {source_path}")
        return 1

    source = create_engine(f"sqlite:///{source_path.as_posix()}")
    tables = Base.metadata.sorted_tables  # parents before children (foreign keys)

    print(f"Target: {target.url.render_as_string(hide_password=True)}")
    print("Creating tables in the cloud database (alembic upgrade head)…")
    upgrade_db()

    with target.connect() as t:
        existing = {tb.name: t.execute(select(func.count()).select_from(tb)).scalar_one() for tb in tables}
    # The app seeds learning modules on startup, so those may exist already; they get replaced by the local copy
    # (module progress refers to the local module ids). Anything else means real data is there: stop.
    filled = {k: v for k, v in existing.items() if v and k not in SEEDED}
    if filled:
        print(f"Refusing to copy: the cloud database already has data ({', '.join(f'{k}={v}' for k, v in filled.items())}).")
        return 1

    copied: dict[str, int] = {}
    with source.connect() as s, target.begin() as t:
        for name in SEEDED:
            t.execute(Base.metadata.tables[name].delete())
        for tb in tables:
            rows = [dict(r._mapping) for r in s.execute(select(tb))]
            for i in range(0, len(rows), BATCH):
                t.execute(tb.insert(), rows[i : i + BATCH])
            copied[tb.name] = len(rows)
            if rows:
                print(f"  {tb.name:<20} {len(rows):>6} rows")

    # Verify
    ok = True
    with source.connect() as s, target.connect() as t:
        for tb in tables:
            a = s.execute(select(func.count()).select_from(tb)).scalar_one()
            b = t.execute(select(func.count()).select_from(tb)).scalar_one()
            if a != b:
                ok = False
                print(f"  MISMATCH {tb.name}: local {a} vs cloud {b}")
    total = sum(copied.values())
    print(f"\n{'All' if ok else 'NOT all'} tables match. Copied {total} rows into the cloud database.")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
