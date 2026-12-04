from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.dependencies.auth import require_manager
from app.core.database import get_db
from app.models.enums import AuditRequestType, RequestStatus
from app.models.user import User
from app.schemas.leave import AuditLogResponse
from app.services.audit_service import AuditService

router = APIRouter(prefix="/audit", tags=["Audit Trail"])


@router.get(
    "",
    response_model=list[AuditLogResponse],
    summary="Retrieve read-only audit trail for manager's assigned team",
)
def list_team_audit_trail(
    request_type: AuditRequestType | None = Query(default=None),
    status_filter: RequestStatus | None = Query(default=None, alias="status"),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    manager: User = Depends(require_manager),
    db: Session = Depends(get_db),
) -> list[AuditLogResponse]:
    return AuditService(db).list_manager_audit_trail(
        manager,
        request_type=request_type,
        status=status_filter,
        date_from=date_from,
        date_to=date_to,
    )
