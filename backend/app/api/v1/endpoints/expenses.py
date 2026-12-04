from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.dependencies.auth import get_current_user, require_manager
from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.models.enums import RequestStatus
from app.models.user import User
from app.schemas.expense import (
    ExpenseClaimDetailResponse,
    ExpenseClaimResponse,
    ExpenseDecisionRequest,
    ExpenseExtractRequest,
    ExpenseExtractResponse,
    ExpenseSubmitRequest,
)
from app.services.expense_service import ExpenseService

router = APIRouter(prefix="/expenses", tags=["Expense Management"])


@router.post(
    "/extract",
    response_model=ExpenseExtractResponse,
    summary="Extract structured expense items from plain English for confirmation",
)
def extract_expense_preview(
    payload: ExpenseExtractRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> ExpenseExtractResponse:
    return ExpenseService(db=db, settings=settings).extract_preview(
        current_user=current_user,
        description=payload.description,
    )


@router.post(
    "",
    response_model=ExpenseClaimResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit confirmed expense line items with deterministic policy enforcement",
)
def submit_expense_claim(
    payload: ExpenseSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> ExpenseClaimResponse:
    return ExpenseService(db=db, settings=settings).submit_claim(
        current_user=current_user,
        payload=payload,
    )


@router.get(
    "/me",
    response_model=list[ExpenseClaimResponse],
    summary="Retrieve authenticated employee's expense claim history",
)
def list_my_expense_claims(
    status_filter: RequestStatus | None = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ExpenseClaimResponse]:
    return ExpenseService(db=db).list_my_claims(current_user, status=status_filter)


@router.get(
    "/pending",
    response_model=list[ExpenseClaimResponse],
    summary="Retrieve pending expense claims for manager's assigned team",
)
def list_pending_expense_claims(
    manager: User = Depends(require_manager),
    db: Session = Depends(get_db),
) -> list[ExpenseClaimResponse]:
    return ExpenseService(db=db).list_pending_for_manager(manager)


@router.get(
    "/team",
    response_model=list[ExpenseClaimResponse],
    summary="Retrieve expense claims for manager's assigned team",
)
def list_team_expense_claims(
    status_filter: RequestStatus | None = Query(default=None, alias="status"),
    employee_id: str | None = Query(default=None),
    manager: User = Depends(require_manager),
    db: Session = Depends(get_db),
) -> list[ExpenseClaimResponse]:
    return ExpenseService(db=db).list_team_claims_for_manager(
        manager,
        status=status_filter,
        employee_id=employee_id,
    )


@router.get(
    "/{claim_id}",
    response_model=ExpenseClaimDetailResponse,
    summary="Retrieve expense claim details and chronological audit trail",
)
def get_expense_claim_detail(
    claim_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ExpenseClaimDetailResponse:
    return ExpenseService(db=db).get_claim_detail(current_user, claim_id)


@router.post(
    "/{claim_id}/approve",
    response_model=ExpenseClaimResponse,
    summary="Approve a pending expense claim after policy revalidation",
)
def approve_expense_claim(
    claim_id: str,
    payload: ExpenseDecisionRequest | None = None,
    manager: User = Depends(require_manager),
    db: Session = Depends(get_db),
) -> ExpenseClaimResponse:
    remarks = payload.manager_remarks if payload else None
    return ExpenseService(db=db).approve_claim(manager, claim_id, manager_remarks=remarks)


@router.post(
    "/{claim_id}/reject",
    response_model=ExpenseClaimResponse,
    summary="Reject a pending expense claim",
)
def reject_expense_claim(
    claim_id: str,
    payload: ExpenseDecisionRequest | None = None,
    manager: User = Depends(require_manager),
    db: Session = Depends(get_db),
) -> ExpenseClaimResponse:
    remarks = payload.manager_remarks if payload else None
    return ExpenseService(db=db).reject_claim(manager, claim_id, manager_remarks=remarks)
