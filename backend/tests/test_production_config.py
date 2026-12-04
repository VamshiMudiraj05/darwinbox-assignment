import subprocess
import sys
from pathlib import Path

import pytest
from pydantic import ValidationError
from sqlalchemy.orm import sessionmaker

from app.core.config import Settings
from app.core.database import build_db_connect_args, create_db_engine
from app.db.seed import seed_demo_data
from app.models import User


def test_production_settings_reject_weak_jwt_secret_and_wildcard_cors() -> None:
    # Default secret must fail in production
    with pytest.raises(ValidationError):
        Settings(
            environment="production",
            cors_origins=["https://policyflow.vercel.app"],
            database_url="postgresql://user:pass@localhost:5432/policyflow",
        )

    # Short secret must fail in production
    with pytest.raises(ValidationError):
        Settings(
            environment="production",
            jwt_secret_key="too-short",
            cors_origins=["https://policyflow.vercel.app"],
            database_url="postgresql://user:pass@localhost:5432/policyflow",
        )

    # Wildcard CORS must fail in production
    with pytest.raises(ValidationError):
        Settings(
            environment="production",
            jwt_secret_key="s" * 40,
            cors_origins=["*"],
            database_url="postgresql://user:pass@localhost:5432/policyflow",
        )


def test_supabase_postgresql_url_normalization_and_pooler_connect_args() -> None:
    cfg = Settings(
        environment="production",
        jwt_secret_key="p" * 40,
        cors_origins="https://policyflow.vercel.app",
        database_url=(
            "postgres://postgres.proj:p@ssword@aws-0-ap-south-1.pooler.supabase.com:6543/postgres"
        ),
    )
    assert cfg.database_url.startswith("postgresql+psycopg://postgres.proj:p%40ssword@")
    assert cfg.is_sqlite is False

    args = build_db_connect_args(cfg)
    assert args["prepare_threshold"] is None
    assert args["sslmode"] == "require"
    assert args["connect_timeout"] == 10


def test_alembic_upgrade_head_and_idempotent_seed_preserve_data(tmp_path: Path) -> None:
    db_file = tmp_path / "alembic_deploy_verify.db"
    backend_dir = Path(__file__).resolve().parents[1]
    env = {
        **dict(__import__("os").environ),
        "ENVIRONMENT": "development",
        "DATABASE_URL": f"sqlite:///{db_file.as_posix()}",
    }

    alembic_exe = Path(sys.executable).with_name("alembic.exe")
    cmd = (
        [str(alembic_exe), "upgrade", "head"]
        if alembic_exe.exists()
        else [sys.executable, "-m", "alembic", "upgrade", "head"]
    )
    res = subprocess.run(cmd, cwd=backend_dir, env=env, capture_output=True, text=True, check=False)
    assert res.returncode == 0, res.stderr or res.stdout

    settings = Settings(database_url=f"sqlite:///{db_file.as_posix()}", environment="development")
    engine = create_db_engine(settings)
    LocalSession = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    try:
        with LocalSession() as db:
            first = seed_demo_data(db)
            assert first["users_created"] == 4
            aarav = db.query(User).filter(User.employee_id == "EMP-001").one()
            aarav.designation = "Staff Software Engineer"
            db.commit()

        # Re-running seed must remain idempotent and never overwrite existing records
        with LocalSession() as db:
            second = seed_demo_data(db)
            assert second["users_created"] == 0
            aarav_after = db.query(User).filter(User.employee_id == "EMP-001").one()
            assert aarav_after.designation == "Staff Software Engineer"
    finally:
        engine.dispose()
