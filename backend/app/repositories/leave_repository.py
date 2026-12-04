from datetime import date, datetime

from sqlalchemy import select, update
from sqlalchemy.orm import Session, joinedload

from app.models.base import utc_now
from app.models.enums import RequestStatus
from app.models.leave_balance import LeaveBalance
from app.models.leave_request import LeaveRequest
from app.models.user import User
from app.repositories.base import BaseRepository


class LeaveRepository(BaseRepository[LeaveRequest]):
    """Data-access operations for leave balances and leave requests."""

    def __init__(self, db: Session) -> None:
        super().__init__(LeaveRequest, db)

    def _supports_row_locks(self) -> bool:
        return self.db.bind is not None and self.db.bind.dialect.name != "sqlite"

    def get_balance_by_employee_id(
        self,
        employee_id: str,
        for_update: bool = False,
    ) -> LeaveBalance | None:
        stmt = select(LeaveBalance).where(LeaveBalance.employee_id == employee_id)
        if for_update and self._supports_row_locks():
            stmt = stmt.with_for_update()
        return self.db.scalar(stmt)

    def atomic_reserve_balance(self, employee_id: str, days: int) -> bool:
        """Atomically reserve pending days only if sufficient available balance exists."""
        if days <= 0:
            return False
        stmt = (
            update(LeaveBalance)
            .where(
                LeaveBalance.employee_id == employee_id,
                (
                    LeaveBalance.total_allocated_days
                    - LeaveBalance.used_days
                    - LeaveBalance.reserved_pending_days
                )
                >= days,
            )
            .values(
                reserved_pending_days=LeaveBalance.reserved_pending_days + days,
                updated_at=utc_now(),
            )
        )
        result = self.db.execute(stmt)
        return (result.rowcount or 0) == 1

    def atomic_approve_balance(self, employee_id: str, days: int) -> bool:
        """Atomically move reserved pending days into used days upon manager approval."""
        if days <= 0:
            return False
        stmt = (
            update(LeaveBalance)
            .where(
                LeaveBalance.employee_id == employee_id,
                LeaveBalance.reserved_pending_days >= days,
                (LeaveBalance.used_days + days) <= LeaveBalance.total_allocated_days,
            )
            .values(
                reserved_pending_days=LeaveBalance.reserved_pending_days - days,
                used_days=LeaveBalance.used_days + days,
                updated_at=utc_now(),
            )
        )
        result = self.db.execute(stmt)
        return (result.rowcount or 0) == 1

    def atomic_release_reserved_balance(self, employee_id: str, days: int) -> bool:
        """Atomically release reserved pending days upon rejection."""
        if days <= 0:
            return False
        stmt = (
            update(LeaveBalance)
            .where(
                LeaveBalance.employee_id == employee_id,
                LeaveBalance.reserved_pending_days >= days,
            )
            .values(
                reserved_pending_days=LeaveBalance.reserved_pending_days - days,
                updated_at=utc_now(),
            )
        )
        result = self.db.execute(stmt)
        return (result.rowcount or 0) == 1

    def find_overlapping_requests(
        self,
        employee_id: str,
        start_date: date,
        end_date: date,
    ) -> list[LeaveRequest]:
        """Return any PENDING or APPROVED leave requests overlapping [start_date, end_date]."""
        stmt = (
            select(LeaveRequest)
            .where(
                LeaveRequest.employee_id == employee_id,
                LeaveRequest.status.in_(
                    [RequestStatus.PENDING.value, RequestStatus.APPROVED.value]
                ),
                LeaveRequest.start_date <= end_date,
                LeaveRequest.end_date >= start_date,
            )
            .order_by(LeaveRequest.start_date.asc())
        )
        return list(self.db.scalars(stmt).all())

    def get_request_by_id(
        self,
        leave_id: str,
        for_update: bool = False,
    ) -> LeaveRequest | None:
        stmt = (
            select(LeaveRequest)
            .options(joinedload(LeaveRequest.employee), joinedload(LeaveRequest.reviewer))
            .where(LeaveRequest.id == leave_id)
        )
        if for_update and self._supports_row_locks():
            stmt = stmt.with_for_update(of=LeaveRequest)
        return self.db.scalar(stmt)

    def atomic_transition_status(
        self,
        leave_id: str,
        new_status: RequestStatus,
        reviewer_id: str,
        manager_remarks: str | None,
        reviewed_at: datetime,
    ) -> bool:
        """Atomically transition a leave request from PENDING to APPROVED or REJECTED."""
        stmt = (
            update(LeaveRequest)
            .where(
                LeaveRequest.id == leave_id,
                LeaveRequest.status == RequestStatus.PENDING.value,
            )
            .values(
                status=new_status.value,
                reviewed_by=reviewer_id,
                manager_remarks=manager_remarks,
                reviewed_at=reviewed_at,
            )
        )
        result = self.db.execute(stmt)
        return (result.rowcount or 0) == 1

    def list_by_employee(
        self,
        employee_id: str,
        status: RequestStatus | None = None,
    ) -> list[LeaveRequest]:
        stmt = (
            select(LeaveRequest)
            .options(joinedload(LeaveRequest.employee), joinedload(LeaveRequest.reviewer))
            .where(LeaveRequest.employee_id == employee_id)
        )
        if status is not None:
            stmt = stmt.where(LeaveRequest.status == status.value)
        stmt = stmt.order_by(LeaveRequest.submitted_at.desc())
        return list(self.db.scalars(stmt).all())

    def list_for_manager(
        self,
        manager_id: str,
        status: RequestStatus | None = None,
        employee_id: str | None = None,
    ) -> list[LeaveRequest]:
        stmt = (
            select(LeaveRequest)
            .join(User, LeaveRequest.employee_id == User.id)
            .options(joinedload(LeaveRequest.employee), joinedload(LeaveRequest.reviewer))
            .where(User.manager_id == manager_id, User.is_active.is_(True))
        )
        if employee_id is not None:
            stmt = stmt.where(LeaveRequest.employee_id == employee_id)
        if status is not None:
            stmt = stmt.where(LeaveRequest.status == status.value)
        stmt = stmt.order_by(LeaveRequest.submitted_at.desc())
        return list(self.db.scalars(stmt).all())
