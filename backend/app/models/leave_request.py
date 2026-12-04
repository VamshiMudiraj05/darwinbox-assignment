from datetime import date, datetime
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import UUIDPrimaryKeyMixin, utc_now
from app.models.enums import RequestStatus

if TYPE_CHECKING:
    from app.models.user import User


class LeaveRequest(UUIDPrimaryKeyMixin, Base):
    """Employee leave request with weekday-only calculated working days."""

    __tablename__ = "leave_requests"
    __table_args__ = (
        CheckConstraint("end_date >= start_date", name="ck_leave_requests_date_order"),
        CheckConstraint("calculated_working_days > 0", name="ck_leave_requests_positive_days"),
        CheckConstraint(
            "leave_type IN ('ANNUAL', 'SICK', 'CASUAL', 'UNPAID')",
            name="ck_leave_requests_valid_type",
        ),
        CheckConstraint(
            "status IN ('PENDING', 'APPROVED', 'REJECTED')",
            name="ck_leave_requests_valid_status",
        ),
        Index("ix_leave_requests_employee_status", "employee_id", "status"),
    )

    employee_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    leave_type: Mapped[str] = mapped_column(String(32), nullable=False)
    calculated_working_days: Mapped[int] = mapped_column(Integer, nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(
        String(32),
        default=RequestStatus.PENDING.value,
        index=True,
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
        back_populates="leave_requests",
        foreign_keys=[employee_id],
    )
    reviewer: Mapped["User | None"] = relationship(
        "User",
        foreign_keys=[reviewed_by],
    )
