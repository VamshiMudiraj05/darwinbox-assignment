from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.dependencies.auth import get_current_user, require_manager
from app.core.database import get_db
from app.models.enums import RequestStatus
from app.models.user import User
from app.schemas.auth import LeaveBalanceSummary
from app.schemas.leave import (
    LeaveDecisionRequest,
    LeavePreviewRequest,
    LeavePreviewResponse,
    LeaveRequestDetailResponse,
    LeaveRequestResponse,
    LeaveSubmitRequest,
)
from app.services.leave_service import LeaveService

router = APIRouter(prefix="/leaves", tags=["Leave Management"])


@router.get(
    "/balance",
    response_model=LeaveBalanceSummary,
    summary="Retrieve authenticated employee's leave balance",
)
def get_my_leave_balance(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> LeaveBalanceSummary:
    return LeaveService(db).get_balance(current_user)


@router.post(
    "/preview",
    response_model=LeavePreviewResponse,
    summary="Preview backend working-day calculation and balance eligibility",
)
def preview_leave_request(
    payload: LeavePreviewRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> LeavePreviewResponse:
    return LeaveService(db).preview_leave(current_user, payload)


@router.post(
    "",
    response_model=LeaveRequestResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a leave request",
)
def submit_leave_request(
    payload: LeaveSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> LeaveRequestResponse:
    return LeaveService(db).submit_leave(current_user, payload)


@router.get(
    "/me",
    response_model=list[LeaveRequestResponse],
    summary="Retrieve authenticated employee's personal leave history",
)
def list_my_leave_requests(
    status_filter: RequestStatus | None = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[LeaveRequestResponse]:
    return LeaveService(db).list_my_leaves(current_user, status=status_filter)


@router.get(
    "/pending",
    response_model=list[LeaveRequestResponse],
    summary="Retrieve pending leave requests for manager's assigned team",
)
def list_pending_leave_requests(
    manager: User = Depends(require_manager),
    db: Session = Depends(get_db),
) -> list[LeaveRequestResponse]:
    return LeaveService(db).list_pending_for_manager(manager)


@router.get(
    "/team",
    response_model=list[LeaveRequestResponse],
    summary="Retrieve leave requests for manager's assigned team",
)
def list_team_leave_requests(
    status_filter: RequestStatus | None = Query(default=None, alias="status"),
    employee_id: str | None = Query(default=None),
    manager: User = Depends(require_manager),
    db: Session = Depends(get_db),
) -> list[LeaveRequestResponse]:
    return LeaveService(db).list_team_leaves_for_manager(
        manager,
        status=status_filter,
        employee_id=employee_id,
    )


@router.get(
    "/{leave_id}",
    response_model=LeaveRequestDetailResponse,
    summary="Retrieve leave request details and audit trail",
)
def get_leave_request_detail(
    leave_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> LeaveRequestDetailResponse:
    return LeaveService(db).get_leave_detail(current_user, leave_id)


@router.post(
    "/{leave_id}/approve",
    response_model=LeaveRequestResponse,
    summary="Approve a pending leave request",
)
def approve_leave_request(
    leave_id: str,
    payload: LeaveDecisionRequest | None = None,
    manager: User = Depends(require_manager),
    db: Session = Depends(get_db),
) -> LeaveRequestResponse:
    remarks = payload.manager_remarks if payload else None
    return LeaveService(db).approve_leave(manager, leave_id, manager_remarks=remarks)


@router.post(
    "/{leave_id}/reject",
    response_model=LeaveRequestResponse,
    summary="Reject a pending leave request",
)
def reject_leave_request(
    leave_id: str,
    payload: LeaveDecisionRequest | None = None,
    manager: User = Depends(require_manager),
    db: Session = Depends(get_db),
) -> LeaveRequestResponse:
    remarks = payload.manager_remarks if payload else None
    return LeaveService(db).reject_leave(manager, leave_id, manager_remarks=remarks)
