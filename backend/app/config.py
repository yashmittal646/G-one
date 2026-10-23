from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", extra="ignore")

    app_name: str = "Lifelong Health Companion"
    database_url: str = f"sqlite:///{(BASE_DIR / 'data' / 'app.db').as_posix()}"
    storage_dir: Path = BASE_DIR / "data" / "uploads"
    max_upload_mb: int = 15

    jwt_secret: str = "change-me-in-.env"
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 60 * 24 * 7
    child_session_minutes: int = 60 * 3

    # Age rules
    self_login_age: int = 14
    adult_age: int = 18

    # AI: "ollama" (free, local) or "anthropic" (paid, needs ANTHROPIC_API_KEY)
    ai_provider: str = "ollama"
    ollama_url: str = "http://localhost:11434"
    ollama_chat_model: str = "gemma3:4b"
    ollama_vision_model: str = "gemma3:4b"
    anthropic_model: str = "claude-opus-5-5"

    run_scheduler: bool = True


@lru_cache
def get_settings() -> Settings:
    return Settings()
