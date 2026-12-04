from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.audit_log import AuditLog
from app.models.enums import AuditActorType, AuditRequestType
from app.repositories.base import BaseRepository


class AuditRepository(BaseRepository[AuditLog]):
    """Data-access operations for immutable request audit trail records."""

    def __init__(self, db: Session) -> None:
        super().__init__(AuditLog, db)

    def create_log(
        self,
        *,
        request_type: AuditRequestType,
        request_id: str,
        actor_id: str | None,
        actor_type: AuditActorType,
        action: str,
        previous_status: str | None,
        new_status: str,
        reason: str | None = None,
    ) -> AuditLog:
        entry = AuditLog(
            request_type=request_type.value,
            request_id=request_id,
            actor_id=actor_id,
            actor_type=actor_type.value,
            action=action,
            previous_status=previous_status,
            new_status=new_status,
            reason=reason,
        )
        return self.add(entry)

    def list_for_request(
        self,
        request_type: AuditRequestType,
        request_id: str,
    ) -> list[AuditLog]:
        stmt = (
            select(AuditLog)
            .options(joinedload(AuditLog.actor))
            .where(
                AuditLog.request_type == request_type.value,
                AuditLog.request_id == request_id,
            )
            .order_by(AuditLog.created_at.asc())
        )
        return list(self.db.scalars(stmt).all())
