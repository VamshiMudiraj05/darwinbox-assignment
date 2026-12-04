from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import JSON, BigInteger, CheckConstraint, DateTime, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import UUIDPrimaryKeyMixin, utc_now
from app.models.enums import ApprovalMethod, RequestStatus

if TYPE_CHECKING:
    from app.models.expense_line_item import ExpenseLineItem
    from app.models.user import User


class ExpenseClaim(UUIDPrimaryKeyMixin, Base):
    """Plain-English employee expense claim backed by exact integer paise."""

    __tablename__ = "expense_claims"
    __table_args__ = (
        CheckConstraint("total_amount_paise > 0", name="ck_expense_claims_positive_amount"),
        CheckConstraint(
            "status IN ('PENDING', 'APPROVED', 'REJECTED')",
            name="ck_expense_claims_valid_status",
        ),
        CheckConstraint(
            "approval_method IN ('PENDING', 'AUTO', 'MANAGER')",
            name="ck_expense_claims_valid_approval_method",
        ),
        Index("ix_expense_claims_employee_status", "employee_id", "status"),
    )

    employee_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    original_description: Mapped[str] = mapped_column(Text, nullable=False)
    total_amount_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    currency: Mapped[str] = mapped_column(String(3), default="INR", nullable=False)
    status: Mapped[str] = mapped_column(
        String(32),
        default=RequestStatus.PENDING.value,
        index=True,
        nullable=False,
    )
    policy_validation_result: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    approval_method: Mapped[str] = mapped_column(
        String(32),
        default=ApprovalMethod.PENDING.value,
        nullable=False,
    )
    manager_remarks: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_by: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    employee: Mapped["User"] = relationship(
        "User",
        back_populates="expense_claims",
        foreign_keys=[employee_id],
    )
    reviewer: Mapped["User | None"] = relationship(
        "User",
        foreign_keys=[reviewed_by],
    )
    line_items: Mapped[list["ExpenseLineItem"]] = relationship(
        "ExpenseLineItem",
        back_populates="claim",
        cascade="all, delete-orphan",
    )
