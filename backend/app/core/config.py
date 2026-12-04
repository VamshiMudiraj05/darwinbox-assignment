from functools import lru_cache
from typing import Any, Literal

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables and optional .env file."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application
    app_name: str = "PolicyFlow API"
    app_version: str = "0.1.0"
    environment: Literal["development", "staging", "production", "test"] = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"

    # Logging
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"
    log_format: Literal["json", "text"] = "json"

    # Database
    database_url: str = Field(default="sqlite:///./policyflow.db")
    db_echo: bool = False

    # CORS
    cors_origins: list[str] = Field(
        default_factory=lambda: ["http://localhost:5173", "http://127.0.0.1:5173"]
    )

    # Security / JWT foundation
    jwt_secret_key: str = "change-me-in-production-use-a-long-random-secret"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60

    # Explicit opt-in required to run demo seed script in production environments
    enable_demo_seed: bool = False

    # Optional Gemini API integration (backend-only)
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-3.1-flash-lite"
    gemini_timeout_seconds: float = 10.0

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: Any) -> list[str]:
        """Support comma-separated strings or JSON arrays for CORS_ORIGINS."""
        if isinstance(value, str):
            stripped = value.strip()
            if not stripped:
                return []
            if stripped.startswith("["):
                import json

                parsed = json.loads(stripped)
                return [str(origin).strip() for origin in parsed if str(origin).strip()]
            return [origin.strip() for origin in stripped.split(",") if origin.strip()]
        if isinstance(value, list):
            return [str(origin).strip() for origin in value if str(origin).strip()]
        raise ValueError("CORS_ORIGINS must be a list or comma-separated string.")

    @field_validator("database_url")
    @classmethod
    def normalize_database_url(cls, value: str) -> str:
        """Normalize Postgres scheme and percent-encode unescaped '@' in passwords."""
        url = value.strip()
        if url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql+psycopg://", 1)
        elif url.startswith("postgresql://") and "+psycopg" not in url:
            url = url.replace("postgresql://", "postgresql+psycopg://", 1)

        if "://" in url and not url.startswith("sqlite"):
            scheme, rest = url.split("://", 1)
            authority, slash, tail = rest.partition("/")
            if authority.count("@") > 1:
                userinfo, host = authority.rsplit("@", 1)
                if ":" in userinfo:
                    user, password = userinfo.split(":", 1)
                    userinfo = f"{user}:{password.replace('@', '%40')}"
                url = f"{scheme}://{userinfo}@{host}{slash}{tail}"
        return url

    @model_validator(mode="after")
    def validate_production_security(self) -> "Settings":
        """Enforce strong secrets and explicit CORS origins in production."""
        if self.environment == "production":
            default_secret = "change-me-in-production-use-a-long-random-secret"
            if (
                self.jwt_secret_key == default_secret
                or len(self.jwt_secret_key.strip()) < 32
            ):
                raise ValueError(
                    "In production, JWT_SECRET_KEY must be a random secret of at least "
                    "32 characters."
                )
            if not self.cors_origins or "*" in self.cors_origins:
                raise ValueError(
                    "In production, CORS_ORIGINS must explicitly list allowed frontend origins "
                    "(wildcards are not permitted)."
                )
        return self

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
