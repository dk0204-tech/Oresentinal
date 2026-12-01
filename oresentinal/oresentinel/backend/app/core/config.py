from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
PROJECT_DIR = BACKEND_DIR.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(PROJECT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "OreSentinel AI"
    app_version: str = "1.0.0"
    environment: str = "development"  # development | test | production
    api_prefix: str = "/api/v1"

    # Datastore ---------------------------------------------------------------
    database_url: str = f"sqlite:///{(BACKEND_DIR / 'var' / 'osresentinel.db').as_posix()}"
    auto_create_schema: bool = True

    # Media ------------------------------------------------------------------
    media_dir: Path = BACKEND_DIR / "var" / "media"
    exports_dir: Path = BACKEND_DIR / "var" / "exports"
    max_upload_bytes: int = 12 * 1024 * 1024
    max_image_pixels: int = 40_000_000
    max_video_frames: int = 48

    # Object storage (Supabase Storage, optional but needed on ephemeral hosts) --
    supabase_url: str | None = None
    supabase_service_key: str | None = None
    supabase_storage_bucket: str = "oresentinel-media"
    supabase_storage_timeout: float = 30.0

    # Auth -------------------------------------------------------------------
    session_ttl_hours: int = 12
    # None derives from ENVIRONMENT: secure cookies in production only.
    cookie_secure: bool | None = None
    cookie_samesite: str = "lax"
    demo_admin_email: str = "admin@oresentinel.local"
    demo_analyst_email: str = "analyst@oresentinel.local"
    demo_viewer_email: str = "viewer@oresentinel.local"
    demo_password: str = "Sentinel#2026"

    # CORS -------------------------------------------------------------------
    cors_origins: str = "http://127.0.0.1:5173,http://localhost:5173"

    # Copilot (optional OpenAI-compatible provider) ---------------------------
    copilot_base_url: str = "https://api.openai.com/v1"
    copilot_model: str = "gpt-4o-mini"
    copilot_api_key: str | None = None
    copilot_timeout_seconds: float = 45.0
    copilot_max_tool_rounds: int = 3

    # Queue / sync -----------------------------------------------------------
    queue_max_attempts: int = 4
    queue_batch_size: int = 20

    # Detection --------------------------------------------------------------
    detection_min_area_ratio: float = 0.0012
    detection_max_candidates: int = 24
    processing_max_dimension: int = 1600

    @field_validator("database_url", mode="before")
    @classmethod
    def _normalise_database_url(cls, value: object) -> object:
        """Accept the URL forms Supabase and Render hand out.

        `postgres://` and `postgresql://` are rewritten to the psycopg 3 dialect so a
        copied connection string works without editing.
        """
        if isinstance(value, str) and value:
            for prefix in ("postgres://", "postgresql://", "postgresql+psycopg2://"):
                if value.startswith(prefix):
                    return "postgresql+psycopg://" + value[len(prefix) :]
        return value

    @property
    def secure_cookies(self) -> bool:
        return self.environment == "production" if self.cookie_secure is None else self.cookie_secure

    @property
    def storage_configured(self) -> bool:
        return bool(self.supabase_url and self.supabase_service_key)

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def copilot_configured(self) -> bool:
        return bool(self.copilot_api_key)

    def ensure_dirs(self) -> None:
        for path in (self.media_dir, self.exports_dir, self.media_dir.parent):
            path.mkdir(parents=True, exist_ok=True)


@lru_cache
def get_settings() -> Settings:
    return Settings()
