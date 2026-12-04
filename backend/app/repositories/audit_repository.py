from datetime import UTC, date, datetime, time, timedelta

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session, joinedload

from app.models.audit_log import AuditLog
from app.models.enums import AuditActorType, AuditRequestType, RequestStatus
from app.models.expense_claim import ExpenseClaim
from app.models.leave_request import LeaveRequest
from app.models.user import User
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

    def list_for_manager(
        self,
        manager_id: str,
        *,
        request_type: AuditRequestType | None = None,
        status: RequestStatus | None = None,
        date_from: date | None = None,
        date_to: date | None = None,
    ) -> list[tuple[AuditLog, str | None, str | None]]:
        """Return (AuditLog, employee_code, employee_name) scoped strictly to manager's reports."""
        assigned_leave_ids = (
            select(LeaveRequest.id)
            .join(User, LeaveRequest.employee_id == User.id)
            .where(User.manager_id == manager_id)
        )
        assigned_expense_ids = (
            select(ExpenseClaim.id)
            .join(User, ExpenseClaim.employee_id == User.id)
            .where(User.manager_id == manager_id)
        )

        stmt = (
            select(AuditLog)
            .options(joinedload(AuditLog.actor))
            .where(
                or_(
                    and_(
                        AuditLog.request_type == AuditRequestType.LEAVE.value,
                        AuditLog.request_id.in_(assigned_leave_ids),
                    ),
                    and_(
                        AuditLog.request_type == AuditRequestType.EXPENSE.value,
                        AuditLog.request_id.in_(assigned_expense_ids),
                    ),
                )
            )
        )

        if request_type is not None:
            stmt = stmt.where(AuditLog.request_type == request_type.value)
        if status is not None:
            stmt = stmt.where(AuditLog.new_status == status.value)
        if date_from is not None:
            start_dt = datetime.combine(date_from, time.min, tzinfo=UTC)
            stmt = stmt.where(AuditLog.created_at >= start_dt)
        if date_to is not None:
            end_dt = datetime.combine(date_to + timedelta(days=1), time.min, tzinfo=UTC)
            stmt = stmt.where(AuditLog.created_at < end_dt)

        stmt = stmt.order_by(AuditLog.created_at.desc())
        logs = list(self.db.scalars(stmt).all())

        # Resolve request owner metadata for display
        leave_ids = {
            log.request_id for log in logs if log.request_type == AuditRequestType.LEAVE.value
        }
        expense_ids = {
            log.request_id for log in logs if log.request_type == AuditRequestType.EXPENSE.value
        }

        owner_map: dict[tuple[str, str], tuple[str, str]] = {}
        if leave_ids:
            leave_owners = self.db.execute(
                select(LeaveRequest.id, User.employee_id, User.full_name)
                .join(User, LeaveRequest.employee_id == User.id)
                .where(LeaveRequest.id.in_(leave_ids))
            ).all()
            for req_id, emp_code, full_name in leave_owners:
                owner_map[(AuditRequestType.LEAVE.value, req_id)] = (emp_code, full_name)

        if expense_ids:
            expense_owners = self.db.execute(
                select(ExpenseClaim.id, User.employee_id, User.full_name)
                .join(User, ExpenseClaim.employee_id == User.id)
                .where(ExpenseClaim.id.in_(expense_ids))
            ).all()
            for req_id, emp_code, full_name in expense_owners:
                owner_map[(AuditRequestType.EXPENSE.value, req_id)] = (emp_code, full_name)

        results: list[tuple[AuditLog, str | None, str | None]] = []
        for log in logs:
            emp_code, full_name = owner_map.get(
                (log.request_type, log.request_id),
                (None, None),
            )
            results.append((log, emp_code, full_name))
        return results
