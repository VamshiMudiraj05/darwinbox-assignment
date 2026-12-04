from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.logging import get_logger
from app.schemas.common import HealthCheckResponse
from app.utils.datetime import current_utc_timestamp

logger = get_logger("app.services.health")


class HealthService:
    """Provides service and database connectivity health diagnostics."""

    def __init__(self, db: Session, settings: Settings) -> None:
        self.db = db
        self.settings = settings

    def check(self) -> HealthCheckResponse:
        db_status = "connected"
        overall_status = "healthy"
        try:
            self.db.execute(text("SELECT 1"))
        except SQLAlchemyError as exc:
            logger.error("Database health check failed", exc_info=exc)
            db_status = "disconnected"
            overall_status = "degraded"

        return HealthCheckResponse(
            status=overall_status,
            service=self.settings.app_name,
            version=self.settings.app_version,
            environment=self.settings.environment,
            database=db_status,
            timestamp=current_utc_timestamp(),
        )
