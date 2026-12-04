from datetime import date

from sqlalchemy.orm import Session

from app.models.enums import AuditRequestType, RequestStatus
from app.models.user import User
from app.repositories.audit_repository import AuditRepository
from app.schemas.leave import AuditLogResponse


class AuditService:
    """Read-only audit log query service scoped strictly by manager authorization."""

    def __init__(self, db: Session) -> None:
        self.audits = AuditRepository(db)

    def list_manager_audit_trail(
        self,
        manager: User,
        *,
        request_type: AuditRequestType | None = None,
        status: RequestStatus | None = None,
        date_from: date | None = None,
        date_to: date | None = None,
    ) -> list[AuditLogResponse]:
        rows = self.audits.list_for_manager(
            manager.id,
            request_type=request_type,
            status=status,
            date_from=date_from,
            date_to=date_to,
        )
        return [
            AuditLogResponse(
                id=log.id,
                request_type=log.request_type,
                request_id=log.request_id,
                actor_id=log.actor_id,
                actor_type=log.actor_type,
                actor_name=log.actor.full_name if log.actor else "SYSTEM",
                employee_code=emp_code,
                employee_name=emp_name,
                action=log.action,
                previous_status=log.previous_status,
                new_status=log.new_status,
                reason=log.reason,
                created_at=log.created_at,
            )
            for log, emp_code, emp_name in rows
        ]
