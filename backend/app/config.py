"""Runtime configuration. All secrets come from environment variables only."""
import os
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")


class Settings:
    def __init__(self) -> None:
        self.database_url: str = os.getenv("DATABASE_URL", f"sqlite:///{BACKEND_DIR / 'factlens.db'}")
        self.ai_provider: str = os.getenv("AI_PROVIDER", "auto").lower()  # auto | gemini | rules
        self.gemini_api_key: str | None = os.getenv("GEMINI_API_KEY") or None
        self.gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-2.0-flash")
        self.ai_timeout_seconds: float = float(os.getenv("AI_TIMEOUT_SECONDS", "20"))
        self.cors_origins: list[str] = [
            o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()
        ]
        self.max_upload_bytes: int = int(os.getenv("MAX_UPLOAD_BYTES", str(5 * 1024 * 1024)))
        self.seed_sample_data: bool = os.getenv("SEED_SAMPLE_DATA", "true").lower() == "true"

    @property
    def llm_enabled(self) -> bool:
        if self.ai_provider == "rules":
            return False
        return bool(self.gemini_api_key)


@lru_cache
def get_settings() -> Settings:
    return Settings()
