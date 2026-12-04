from datetime import date, datetime
from typing import Any

from sqlalchemy import func, select, tuple_, update
from sqlalchemy.orm import Session, joinedload

from app.models.enums import ApprovalMethod, ExpenseCategory, RequestStatus
from app.models.expense_claim import ExpenseClaim
from app.models.expense_line_item import ExpenseLineItem
from app.models.user import User
from app.repositories.base import BaseRepository


class ExpenseRepository(BaseRepository[ExpenseClaim]):
    """Data-access operations for expense claims, line items, and daily aggregations."""

    def __init__(self, db: Session) -> None:
        super().__init__(ExpenseClaim, db)

    def _supports_row_locks(self) -> bool:
        return self.db.bind is not None and self.db.bind.dialect.name != "sqlite"

    def lock_employee_row(self, employee_id: str) -> None:
        """Acquire a row lock on the employee on PostgreSQL to serialize concurrent claims."""
        if not self._supports_row_locks():
            return
        stmt = select(User.id).where(User.id == employee_id).with_for_update()
        self.db.execute(stmt).first()

    def get_daily_totals_for_employee(
        self,
        employee_id: str,
        category_dates: set[tuple[ExpenseCategory, date]],
        exclude_claim_id: str | None = None,
    ) -> dict[tuple[ExpenseCategory, date], int]:
        """Sum existing PENDING and APPROVED line-item paise by (category, expense_date)."""
        if not category_dates:
            return {}

        pairs = [(cat.value, dt) for cat, dt in category_dates]
        stmt = (
            select(
                ExpenseLineItem.category,
                ExpenseLineItem.expense_date,
                func.coalesce(func.sum(ExpenseLineItem.amount_paise), 0),
            )
            .join(ExpenseClaim, ExpenseLineItem.claim_id == ExpenseClaim.id)
            .where(
                ExpenseClaim.employee_id == employee_id,
                ExpenseClaim.status.in_(
                    [RequestStatus.PENDING.value, RequestStatus.APPROVED.value]
                ),
                tuple_(ExpenseLineItem.category, ExpenseLineItem.expense_date).in_(pairs),
            )
        )
        if exclude_claim_id is not None:
            stmt = stmt.where(ExpenseClaim.id != exclude_claim_id)

        stmt = stmt.group_by(ExpenseLineItem.category, ExpenseLineItem.expense_date)

        totals: dict[tuple[ExpenseCategory, date], int] = {}
        for cat_str, exp_date, total_paise in self.db.execute(stmt).all():
            totals[(ExpenseCategory(cat_str), exp_date)] = int(total_paise or 0)
        return totals

    def get_claim_by_id(
        self,
        claim_id: str,
        for_update: bool = False,
    ) -> ExpenseClaim | None:
        stmt = (
            select(ExpenseClaim)
            .options(
                joinedload(ExpenseClaim.employee),
                joinedload(ExpenseClaim.reviewer),
                joinedload(ExpenseClaim.line_items),
            )
            .where(ExpenseClaim.id == claim_id)
        )
        if for_update and self._supports_row_locks():
            stmt = stmt.with_for_update(of=ExpenseClaim)
        return self.db.scalars(stmt).unique().first()

    def atomic_transition_status(
        self,
        *,
        claim_id: str,
        new_status: RequestStatus,
        approval_method: ApprovalMethod,
        reviewer_id: str,
        manager_remarks: str | None,
        reviewed_at: datetime,
        policy_validation_result: dict[str, Any] | None = None,
    ) -> bool:
        """Atomically transition an expense claim from PENDING to APPROVED or REJECTED."""
        values: dict[str, Any] = {
            "status": new_status.value,
            "approval_method": approval_method.value,
            "reviewed_by": reviewer_id,
            "manager_remarks": manager_remarks,
            "reviewed_at": reviewed_at,
        }
        if policy_validation_result is not None:
            values["policy_validation_result"] = policy_validation_result

        stmt = (
            update(ExpenseClaim)
            .where(
                ExpenseClaim.id == claim_id,
                ExpenseClaim.status == RequestStatus.PENDING.value,
            )
            .values(**values)
        )
        result = self.db.execute(stmt)
        return (result.rowcount or 0) == 1

    def list_by_employee(
        self,
        employee_id: str,
        status: RequestStatus | None = None,
    ) -> list[ExpenseClaim]:
        stmt = (
            select(ExpenseClaim)
            .options(
                joinedload(ExpenseClaim.employee),
                joinedload(ExpenseClaim.reviewer),
                joinedload(ExpenseClaim.line_items),
            )
            .where(ExpenseClaim.employee_id == employee_id)
        )
        if status is not None:
            stmt = stmt.where(ExpenseClaim.status == status.value)
        stmt = stmt.order_by(ExpenseClaim.submitted_at.desc())
        return list(self.db.scalars(stmt).unique().all())

    def list_for_manager(
        self,
        manager_id: str,
        status: RequestStatus | None = None,
        employee_id: str | None = None,
    ) -> list[ExpenseClaim]:
        stmt = (
            select(ExpenseClaim)
            .join(User, ExpenseClaim.employee_id == User.id)
            .options(
                joinedload(ExpenseClaim.employee),
                joinedload(ExpenseClaim.reviewer),
                joinedload(ExpenseClaim.line_items),
            )
            .where(User.manager_id == manager_id, User.is_active.is_(True))
        )
        if employee_id is not None:
            stmt = stmt.where(ExpenseClaim.employee_id == employee_id)
        if status is not None:
            stmt = stmt.where(ExpenseClaim.status == status.value)
        stmt = stmt.order_by(ExpenseClaim.submitted_at.desc())
        return list(self.db.scalars(stmt).unique().all())
