from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_SECRET = "change-me-in-.env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", extra="ignore")

    app_name: str = "G-one"
    # "production" turns on the safety checks in check_production().
    environment: str = "development"
    # Where people open the site, e.g. https://g-one.example.com. Used in password-reset emails.
    public_url: str = "http://localhost:5173"
    # Other web addresses allowed to call the API (comma separated). Not needed when the API serves the site itself.
    cors_origins: str = "http://localhost:5173,http://localhost:3000"

    database_url: str = f"sqlite:///{(BASE_DIR / 'data' / 'app.db').as_posix()}"
    storage_dir: Path = BASE_DIR / "data" / "uploads"
    max_upload_mb: int = 15
    # Where uploaded reports go: "database", "local" (storage_dir), or "auto" = database unless it's SQLite.
    file_storage: str = "auto"
    # Folder with the built web app (app.server). Empty = ../frontend/dist.
    web_dir: str = ""

    # Optional email over any SMTP server (e.g. Brevo's free plan, or a Gmail app password). Without it,
    # password-reset links are written to the server log so they still work while testing.
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    mail_from: str = "G-one <no-reply@localhost>"
    # Phone notifications: python -m scripts.vapid_keys. Empty = not offered.
    vapid_private_key: str = ""
    vapid_public_key: str = ""
    # Lets a free outside scheduler call POST /api/internal/run-daily (header X-Cron-Secret).
    cron_secret: str = ""
    alert_email: str = ""  # told when something crashes
    contact_email: str = ""  # gets help requests; shown on the help and privacy pages
    operator_name: str = ""  # who runs this site, shown on the legal pages
    backup_key: str = ""  # python -m scripts.backup new-key

    jwt_secret: str = DEFAULT_SECRET
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 60 * 24 * 7
    child_session_minutes: int = 60 * 3

    # Age rules
    self_login_age: int = 14
    adult_age: int = 18

    # AI: "ollama" (free, on this computer), "cloudflare" (free daily allowance, hosted) or "anthropic" (paid)
    ai_provider: str = "ollama"
    ollama_url: str = "http://localhost:11434"
    ollama_chat_model: str = "gemma3:4b"
    ollama_vision_model: str = "gemma3:4b"
    anthropic_model: str = "claude-opus-5-5"
    # "cloudflare": Workers AI's free daily allowance. Doesn't train on what it's sent.
    cloudflare_account_id: str = ""
    cloudflare_api_token: str = ""
    cloudflare_chat_model: str = "@cf/google/gemma-4-26b-a4b-it"  # passed every check; ~260 calls a day free
    cloudflare_json_model: str = "@cf/google/gemma-4-26b-a4b-it"  # safety checks, visit summaries, reading report text
    cloudflare_vision_model: str = "@cf/google/gemma-4-26b-a4b-it"  # photos of reports

    run_scheduler: bool = True
    signups_per_hour: int = 10  # per network address
    ai_requests_per_10_min: int = 40  # per person
    max_files_mb_per_profile: int = 150
    max_children_per_guardian: int = 15
    # How many proxies of our own sit in front (0 = none). Their part of X-Forwarded-For is believed, nothing else.
    trusted_proxies: int = 0

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"

    @property
    def cors_origin_list(self) -> list[str]:
        origins = [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]
        return [o for o in origins if not (self.is_production and "localhost" in o)]

    @property
    def verify_emails(self) -> bool:
        """Only possible when the server can send mail."""
        return bool(self.smtp_host)


def check_production(settings: Settings) -> None:
    """Refuse to start a public server with settings that would put families' data at risk."""
    if not settings.is_production:
        return
    if settings.jwt_secret == DEFAULT_SECRET or len(settings.jwt_secret) < 32:
        raise RuntimeError("Set JWT_SECRET to a long random value (32+ characters) before running in production.")
    if settings.database_url.startswith("sqlite"):
        raise RuntimeError("Use a hosted database (DATABASE_URL) in production: a local SQLite file is lost on redeploy.")
    if settings.cron_secret and len(settings.cron_secret) < 24:
        raise RuntimeError("Make CRON_SECRET long and random (24+ characters).")
    if not settings.public_url.startswith("https://"):
        raise RuntimeError("Set PUBLIC_URL to the site's https:// address in production.")


@lru_cache
def get_settings() -> Settings:
    return Settings()
