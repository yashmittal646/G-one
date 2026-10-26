import time
from collections.abc import Iterator

from sqlalchemy import create_engine, event, exc
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings

settings = get_settings()


def sqlalchemy_url(url: str) -> str:
    """Accept the URLs hosting providers hand out (postgres://..., postgresql://...) and use the psycopg 3 driver."""
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


DATABASE_URL = sqlalchemy_url(settings.database_url)
is_sqlite = DATABASE_URL.startswith("sqlite")

if is_sqlite:
    settings.storage_dir.parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})

    @event.listens_for(engine, "connect")
    def _enable_sqlite_fk(dbapi_conn, _):
        dbapi_conn.execute("PRAGMA foreign_keys=ON")

else:
    # Cloud Postgres (e.g. Neon) is ~100 ms away, so every round trip counts. Connections that sat idle
    # (the server may have dropped them) are tested before use; busy ones aren't, which saves a round trip
    # per request. The pool doesn't roll back on return either: every Session already ends its own
    # transaction (commit, or rollback in close()). prepare_threshold=None keeps psycopg working through
    # PgBouncer-style poolers (Neon's "-pooler" hostname), which don't support prepared statements.
    engine = create_engine(
        DATABASE_URL,
        pool_recycle=240,
        pool_size=5,
        max_overflow=5,
        pool_reset_on_return=None,
        connect_args={"prepare_threshold": None, "connect_timeout": 15},
    )

    IDLE_PING_SECONDS = 30

    @event.listens_for(engine, "checkin")
    def _stamp(dbapi_conn, record):
        record.info["idle_since"] = time.monotonic()

    @event.listens_for(engine, "checkout")
    def _ping_if_idle(dbapi_conn, record, proxy):
        if time.monotonic() - record.info.get("idle_since", time.monotonic()) < IDLE_PING_SECONDS:
            return
        try:
            with dbapi_conn.cursor() as cur:
                cur.execute("SELECT 1")
            dbapi_conn.rollback()
        except Exception as e:  # the pool discards this connection and opens a fresh one
            raise exc.DisconnectionError() from e


SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
