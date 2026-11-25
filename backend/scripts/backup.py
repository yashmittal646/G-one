"""Encrypted backups of the whole database, uploaded files included.

    python -m scripts.backup new-key                       make a key (put it in .env as BACKUP_KEY and keep a copy elsewhere)
    python -m scripts.backup save D:\\lifelong-backups      back up, check it by restoring into a scratch database, keep the newest 14
    python -m scripts.backup restore FILE --to URL          restore into an EMPTY database (never the one in DATABASE_URL by accident)

Without the key a backup can't be opened by anyone, including you.
"""

import argparse
import base64
import gzip
import json
import sys
from datetime import date, datetime, timezone
from pathlib import Path

from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy import Engine, create_engine, func, select, text

from app import models  # noqa: F401  (registers every table)
from app.config import get_settings
from app.database import Base, engine, sqlalchemy_url

settings = get_settings()
KEEP = 14


def _box() -> Fernet:
    if not settings.backup_key:
        sys.exit("Set BACKUP_KEY in .env first:  python -m scripts.backup new-key")
    return Fernet(settings.backup_key.encode())


def _pack(v):
    if isinstance(v, datetime):
        return {"$t": v.isoformat()}
    if isinstance(v, date):
        return {"$d": v.isoformat()}
    if isinstance(v, (bytes, memoryview)):
        return {"$b": base64.b64encode(bytes(v)).decode()}
    return v


def _unpack(v):
    if isinstance(v, dict) and len(v) == 1:
        if "$t" in v:
            return datetime.fromisoformat(v["$t"])
        if "$d" in v:
            return date.fromisoformat(v["$d"])
        if "$b" in v:
            return base64.b64decode(v["$b"])
    return v


def dump(source: Engine) -> bytes:
    out = {"made": datetime.now(timezone.utc).isoformat(), "tables": {}}
    options = {} if source.dialect.name == "sqlite" else {"isolation_level": "REPEATABLE READ"}  # one consistent moment
    with source.connect().execution_options(**options) as c:
        out["version"] = c.scalar(text("select version_num from alembic_version"))
        for t in Base.metadata.sorted_tables:
            out["tables"][t.name] = [[_pack(v) for v in row] for row in c.execute(select(*t.c))]
        out["columns"] = {t.name: [c.name for c in t.c] for t in Base.metadata.sorted_tables}
        c.rollback()
    return _box().encrypt(gzip.compress(json.dumps(out).encode()))


def load(data: bytes) -> dict:
    try:
        return json.loads(gzip.decompress(_box().decrypt(data)))
    except InvalidToken:
        sys.exit("This backup is damaged, or BACKUP_KEY isn't the key it was made with.")


def restore(backup: dict, target: Engine) -> dict[str, int]:
    """All or nothing. Refuses a database that already has people in it."""
    Base.metadata.create_all(target)
    with target.begin() as c:
        if c.scalar(select(func.count()).select_from(models.User.__table__)):
            sys.exit("The target database isn't empty. Restore into a new one.")
        for t in Base.metadata.sorted_tables:
            rows, names = backup["tables"].get(t.name, []), backup["columns"].get(t.name, [])
            known = {c.name for c in t.c}
            for i in range(0, len(rows), 200):
                c.execute(t.insert(), [{n: _unpack(v) for n, v in zip(names, r) if n in known} for r in rows[i : i + 200]])
        c.execute(text("create table if not exists alembic_version (version_num varchar(32) not null primary key)"))
        c.execute(text("delete from alembic_version"))
        c.execute(text("insert into alembic_version values (:v)"), {"v": backup["version"]})
        return {t.name: c.scalar(select(func.count()).select_from(t)) for t in Base.metadata.sorted_tables}


def verify(data: bytes) -> dict[str, int]:
    """Really restore it, into memory, and compare every value."""
    backup = load(data)
    scratch = create_engine("sqlite://")
    counts = restore(backup, scratch)
    with scratch.connect() as c:
        for t in Base.metadata.sorted_tables:
            again = [[_pack(v) for v in row] for row in c.execute(select(*t.c))]
            key = lambda r: json.dumps(r, sort_keys=True)  # noqa: E731
            if sorted(map(key, again)) != sorted(map(key, backup["tables"][t.name])):
                sys.exit(f"Backup check FAILED for table {t.name}")
    scratch.dispose()
    return counts


def save(folder: Path) -> Path:
    data = dump(engine)
    counts = verify(data)
    folder.mkdir(parents=True, exist_ok=True)
    file = folder / f"lifelong-{datetime.now():%Y-%m-%d-%H%M%S}.backup"
    part = file.with_suffix(".part")
    part.write_bytes(data)
    part.rename(file)
    for old in sorted(folder.glob("lifelong-*.backup"))[:-KEEP]:
        old.unlink()
    print(f"Saved {file} ({len(data) / 1024:.0f} KB). Checked by restoring it: {sum(counts.values())} rows in {len(counts)} tables.")
    return file


def main() -> None:
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("new-key")
    sub.add_parser("save").add_argument("folder", type=Path)
    r = sub.add_parser("restore")
    r.add_argument("file", type=Path)
    r.add_argument("--to", required=True)
    a = p.parse_args()
    if a.cmd == "new-key":
        print(Fernet.generate_key().decode())
    elif a.cmd == "save":
        save(a.folder)
    else:
        counts = restore(load(a.file.read_bytes()), create_engine(sqlalchemy_url(a.to)))
        print(f"Restored {sum(counts.values())} rows.")


if __name__ == "__main__":
    main()
