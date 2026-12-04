from datetime import UTC, datetime

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.exceptions import (
    ConflictException,
    NotFoundException,
    PolicyViolationException,
)
from app.core.logging import get_logger
from app.models.enums import AuditActorType, AuditRequestType, RequestStatus
from app.models.leave_request import LeaveRequest
from app.models.user import User
from app.policies.leave_policy import (
    LeavePolicyEngine,
    LeavePolicyInput,
    calculate_working_days,
)
from app.repositories.audit_repository import AuditRepository
from app.repositories.leave_repository import LeaveRepository
from app.repositories.user_repository import UserRepository
from app.schemas.auth import LeaveBalanceSummary
from app.schemas.leave import (
    AuditLogResponse,
    LeavePreviewRequest,
    LeavePreviewResponse,
    LeaveRequestDetailResponse,
    LeaveRequestResponse,
    LeaveSubmitRequest,
)
from app.services.authorization_service import AuthorizationService

logger = get_logger("app.services.leave")


class LeaveService:
    """Orchestrates leave balance lookups, deterministic policy checks, and atomic transitions."""

    def __init__(self, db: Session) -> None:
        self.db = db
        self.leaves = LeaveRepository(db)
        self.audits = AuditRepository(db)
        self.users = UserRepository(db)
        self.policy = LeavePolicyEngine()

    def _begin_write_transaction(self) -> None:
        """Acquire a concurrency-safe write lock before reading mutable state on SQLite."""
        if self.db.bind is not None and self.db.bind.dialect.name == "sqlite":
            if (
                self.db.in_transaction()
                and not self.db.new
                and not self.db.dirty
                and not self.db.deleted
            ):
                self.db.commit()
            if not self.db.in_transaction():
                self.db.execute(text("BEGIN IMMEDIATE"))

    def get_balance(self, current_user: User) -> LeaveBalanceSummary:
        balance = self.leaves.get_balance_by_employee_id(current_user.id)
        if balance is None:
            raise NotFoundException(
                message="Leave balance record not found for your account.",
                code="LEAVE_BALANCE_NOT_FOUND",
            )
        return LeaveBalanceSummary.model_validate(balance)

    def preview_leave(
        self,
        current_user: User,
        payload: LeavePreviewRequest,
    ) -> LeavePreviewResponse:
        balance = self.leaves.get_balance_by_employee_id(current_user.id)
        available = balance.available_days if balance is not None else 0

        if payload.end_date < payload.start_date:
            return LeavePreviewResponse(
                start_date=payload.start_date,
                end_date=payload.end_date,
                total_calendar_days=0,
                working_days=0,
                weekend_days=0,
                is_valid=False,
                validation_message="End date cannot be earlier than start date.",
                available_balance_days=available,
            )

        calc = calculate_working_days(payload.start_date, payload.end_date)
        overlaps = self.leaves.find_overlapping_requests(
            current_user.id,
            payload.start_date,
            payload.end_date,
        )
        decision = self.policy.evaluate(
            LeavePolicyInput(
                start_date=payload.start_date,
                end_date=payload.end_date,
                available_balance_days=available,
                overlapping_requests_count=len(overlaps),
            )
        )

        return LeavePreviewResponse(
            start_date=payload.start_date,
            end_date=payload.end_date,
            total_calendar_days=calc.total_calendar_days,
            working_days=calc.working_days,
            weekend_days=calc.weekend_days,
            is_valid=decision.allowed,
            validation_message=None if decision.allowed else decision.reason,
            available_balance_days=available,
        )

    def submit_leave(
        self,
        current_user: User,
        payload: LeaveSubmitRequest,
    ) -> LeaveRequestResponse:
        """Validate policies, reserve leave balance, create request, and log audit atomically."""
        try:
            self._begin_write_transaction()

            balance = self.leaves.get_balance_by_employee_id(current_user.id, for_update=True)
            if balance is None:
                raise NotFoundException(
                    message="Leave balance record not found for your account.",
                    code="LEAVE_BALANCE_NOT_FOUND",
                )

            overlaps = self.leaves.find_overlapping_requests(
                current_user.id,
                payload.start_date,
                payload.end_date,
            )

            decision = self.policy.evaluate(
                LeavePolicyInput(
                    start_date=payload.start_date,
                    end_date=payload.end_date,
                    available_balance_days=balance.available_days,
                    overlapping_requests_count=len(overlaps),
                )
            )

            if not decision.allowed:
                if decision.code == "OVERLAPPING_LEAVE_REQUEST":
                    raise ConflictException(message=decision.reason, code=decision.code)
                raise PolicyViolationException(message=decision.reason, code=decision.code)

            working_days = int(decision.metadata["working_days"])

            reserved = self.leaves.atomic_reserve_balance(current_user.id, working_days)
            if not reserved:
                raise PolicyViolationException(
                    message=(
                        f"Requested {working_days} working day(s) exceeds your remaining "
                        f"available leave balance."
                    ),
                    code="INSUFFICIENT_LEAVE_BALANCE",
                )

            leave_request = LeaveRequest(
                employee_id=current_user.id,
                start_date=payload.start_date,
                end_date=payload.end_date,
                leave_type=payload.leave_type.value,
                calculated_working_days=working_days,
                reason=payload.reason,
                status=RequestStatus.PENDING.value,
            )
            self.leaves.add(leave_request)

            self.audits.create_log(
                request_type=AuditRequestType.LEAVE,
                request_id=leave_request.id,
                actor_id=current_user.id,
                actor_type=AuditActorType.USER,
                action="SUBMITTED",
                previous_status=None,
                new_status=RequestStatus.PENDING.value,
                reason=f"Leave request submitted for {working_days} working day(s)",
            )

            self.db.commit()
            loaded = self.leaves.get_request_by_id(leave_request.id)
            logger.info(
                "Leave request submitted",
                extra={
                    "extra_fields": {
                        "leave_id": leave_request.id,
                        "employee_id": current_user.id,
                        "working_days": working_days,
                    }
                },
            )
            return LeaveRequestResponse.model_validate(loaded or leave_request)
        except Exception:
            self.db.rollback()
            raise

    def list_my_leaves(
        self,
        current_user: User,
        status: RequestStatus | None = None,
    ) -> list[LeaveRequestResponse]:
        items = self.leaves.list_by_employee(current_user.id, status=status)
        return [LeaveRequestResponse.model_validate(item) for item in items]

    def list_pending_for_manager(self, manager: User) -> list[LeaveRequestResponse]:
        items = self.leaves.list_for_manager(manager.id, status=RequestStatus.PENDING)
        return [LeaveRequestResponse.model_validate(item) for item in items]

    def list_team_leaves_for_manager(
        self,
        manager: User,
        status: RequestStatus | None = None,
        employee_id: str | None = None,
    ) -> list[LeaveRequestResponse]:
        if employee_id is not None:
            target = self.users.get_by_id_with_balance(employee_id)
            if target is None:
                raise NotFoundException(
                    message="Employee not found.",
                    code="USER_NOT_FOUND",
                )
            AuthorizationService.assert_can_view_employee_profile(actor=manager, target=target)

        items = self.leaves.list_for_manager(
            manager.id,
            status=status,
            employee_id=employee_id,
        )
        return [LeaveRequestResponse.model_validate(item) for item in items]

    def get_leave_detail(
        self,
        current_user: User,
        leave_id: str,
    ) -> LeaveRequestDetailResponse:
        leave = self.leaves.get_request_by_id(leave_id)
        if leave is None:
            raise NotFoundException(
                message="Leave request not found.",
                code="LEAVE_REQUEST_NOT_FOUND",
            )

        AuthorizationService.assert_can_access_employee_record(
            actor=current_user,
            owner_id=leave.employee_id,
            owner_manager_id=leave.employee.manager_id if leave.employee else None,
        )

        logs = self.audits.list_for_request(AuditRequestType.LEAVE, leave.id)
        audit_responses = [
            AuditLogResponse(
                id=log.id,
                request_type=log.request_type,
                request_id=log.request_id,
                actor_id=log.actor_id,
                actor_type=log.actor_type,
                actor_name=log.actor.full_name if log.actor else "SYSTEM",
                action=log.action,
                previous_status=log.previous_status,
                new_status=log.new_status,
                reason=log.reason,
                created_at=log.created_at,
            )
            for log in logs
        ]

        balance = self.leaves.get_balance_by_employee_id(leave.employee_id)
        employee_balance = LeaveBalanceSummary.model_validate(balance) if balance else None

        base_data = LeaveRequestResponse.model_validate(leave).model_dump()
        return LeaveRequestDetailResponse(
            **base_data,
            employee_balance=employee_balance,
            audit_logs=audit_responses,
        )

    def approve_leave(
        self,
        manager: User,
        leave_id: str,
        manager_remarks: str | None = None,
    ) -> LeaveRequestResponse:
        """Atomically approve a pending leave request, move reserved->used days, and audit."""
        return self._transition_leave(
            manager=manager,
            leave_id=leave_id,
            target_status=RequestStatus.APPROVED,
            action="MANAGER_APPROVED",
            manager_remarks=manager_remarks,
        )

    def reject_leave(
        self,
        manager: User,
        leave_id: str,
        manager_remarks: str | None = None,
    ) -> LeaveRequestResponse:
        """Atomically reject a pending leave request, release reserved days, and audit."""
        return self._transition_leave(
            manager=manager,
            leave_id=leave_id,
            target_status=RequestStatus.REJECTED,
            action="MANAGER_REJECTED",
            manager_remarks=manager_remarks,
        )

    def _transition_leave(
        self,
        *,
        manager: User,
        leave_id: str,
        target_status: RequestStatus,
        action: str,
        manager_remarks: str | None,
    ) -> LeaveRequestResponse:
        try:
            self._begin_write_transaction()

            leave = self.leaves.get_request_by_id(leave_id, for_update=True)
            if leave is None:
                raise NotFoundException(
                    message="Leave request not found.",
                    code="LEAVE_REQUEST_NOT_FOUND",
                )

            AuthorizationService.assert_manager_can_review(
                manager=manager,
                owner_manager_id=leave.employee.manager_id if leave.employee else None,
            )

            if leave.status != RequestStatus.PENDING.value:
                raise ConflictException(
                    message=(
                        f"Only pending leave requests can be processed. "
                        f"This request is already {leave.status}."
                    ),
                    code="LEAVE_ALREADY_PROCESSED",
                )

            if target_status == RequestStatus.REJECTED and not (manager_remarks or "").strip():
                raise PolicyViolationException(
                    message="A reason is required when rejecting a leave request.",
                    code="REJECTION_REASON_REQUIRED",
                )

            # Lock balance row before transitioning
            balance = self.leaves.get_balance_by_employee_id(leave.employee_id, for_update=True)
            if balance is None:
                raise NotFoundException(
                    message="Employee leave balance record not found.",
                    code="LEAVE_BALANCE_NOT_FOUND",
                )

            now = datetime.now(UTC)
            transitioned = self.leaves.atomic_transition_status(
                leave_id=leave.id,
                new_status=target_status,
                reviewer_id=manager.id,
                manager_remarks=manager_remarks,
                reviewed_at=now,
            )
            if not transitioned:
                raise ConflictException(
                    message="This leave request has already been processed by another action.",
                    code="LEAVE_ALREADY_PROCESSED",
                )

            days = leave.calculated_working_days
            if target_status == RequestStatus.APPROVED:
                balance_updated = self.leaves.atomic_approve_balance(leave.employee_id, days)
            else:
                balance_updated = self.leaves.atomic_release_reserved_balance(
                    leave.employee_id, days
                )

            if not balance_updated:
                raise PolicyViolationException(
                    message="Leave balance accounting check failed; transaction rolled back.",
                    code="LEAVE_BALANCE_CONSISTENCY_ERROR",
                )

            default_reason = (
                "Leave request approved by manager"
                if target_status == RequestStatus.APPROVED
                else "Leave request rejected by manager"
            )
            self.audits.create_log(
                request_type=AuditRequestType.LEAVE,
                request_id=leave.id,
                actor_id=manager.id,
                actor_type=AuditActorType.USER,
                action=action,
                previous_status=RequestStatus.PENDING.value,
                new_status=target_status.value,
                reason=manager_remarks or default_reason,
            )

            self.db.commit()
            updated = self.leaves.get_request_by_id(leave.id)
            logger.info(
                "Leave request transitioned",
                extra={
                    "extra_fields": {
                        "leave_id": leave.id,
                        "new_status": target_status.value,
                        "manager_id": manager.id,
                    }
                },
            )
            return LeaveRequestResponse.model_validate(updated)
        except Exception:
            self.db.rollback()
            raise
