from alembic import command
from alembic.config import Config

from app.config import BASE_DIR


def upgrade_db() -> None:
    """Bring the database schema up to date (runs on every startup)."""
    cfg = Config(str(BASE_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BASE_DIR / "migrations"))
    cfg.attributes["configure_logging"] = False
    command.upgrade(cfg, "head")
