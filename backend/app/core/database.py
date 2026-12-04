from collections.abc import Generator
from typing import Any

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import Settings, get_settings


class Base(DeclarativeBase):
    """Base declarative class for all SQLAlchemy ORM models."""


def build_db_connect_args(settings: Settings) -> dict[str, Any]:
    """Build dialect-specific connection arguments for SQLite and hosted PostgreSQL."""
    if settings.is_sqlite:
        return {
            "check_same_thread": False,
            "timeout": 30,
        }

    connect_args: dict[str, Any] = {
        # Disable automatic psycopg3 prepared statements for Supabase Supavisor pooler compatibility
        "prepare_threshold": None,
        "connect_timeout": 10,
    }
    lowered_url = settings.database_url.lower()
    is_local_pg = "localhost" in lowered_url or "127.0.0.1" in lowered_url
    if "sslmode=" not in lowered_url and not is_local_pg:
        connect_args["sslmode"] = "require"
    return connect_args


def create_db_engine(settings: Settings) -> Engine:
    """Create a SQLAlchemy engine configured for SQLite or hosted PostgreSQL."""
    connect_args = build_db_connect_args(settings)
    engine_kwargs: dict[str, Any] = {
        "echo": settings.db_echo,
        "pool_pre_ping": True,
    }

    if settings.is_sqlite:
        if ":memory:" in settings.database_url:
            engine_kwargs["poolclass"] = StaticPool
    else:
        engine_kwargs["pool_size"] = 5
        engine_kwargs["max_overflow"] = 5
        engine_kwargs["pool_recycle"] = 1800

    engine = create_engine(
        settings.database_url,
        connect_args=connect_args,
        **engine_kwargs,
    )

    if settings.is_sqlite:
        is_memory = ":memory:" in settings.database_url

        @event.listens_for(engine, "connect")
        def _configure_sqlite_pragmas(dbapi_connection: Any, _: Any) -> None:
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.execute("PRAGMA busy_timeout=30000")
            if not is_memory:
                cursor.execute("PRAGMA journal_mode=WAL")
            cursor.close()

    return engine


settings = get_settings()
engine = create_db_engine(settings)
SessionLocal = sessionmaker(
    bind=engine,
    autocommit=False,
    autoflush=False,
    expire_on_commit=False,
)


def get_db() -> Generator[Session, None, None]:
    """Provide a transactional SQLAlchemy session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
