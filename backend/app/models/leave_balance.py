from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import UUIDPrimaryKeyMixin, utc_now

if TYPE_CHECKING:
    from app.models.user import User


class LeaveBalance(UUIDPrimaryKeyMixin, Base):
    """Tracks allocated, used, and pending reserved leave days per employee."""

    __tablename__ = "leave_balances"
    __table_args__ = (
        CheckConstraint("total_allocated_days >= 0", name="ck_leave_balances_allocated_nonneg"),
        CheckConstraint("used_days >= 0", name="ck_leave_balances_used_nonneg"),
        CheckConstraint("reserved_pending_days >= 0", name="ck_leave_balances_reserved_nonneg"),
        CheckConstraint(
            "used_days + reserved_pending_days <= total_allocated_days",
            name="ck_leave_balances_within_allocation",
        ),
    )

    employee_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        index=True,
        nullable=False,
    )
    total_allocated_days: Mapped[int] = mapped_column(Integer, nullable=False)
    used_days: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    reserved_pending_days: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        onupdate=utc_now,
        nullable=False,
    )

    employee: Mapped["User"] = relationship("User", back_populates="leave_balance")

    @property
    def available_days(self) -> int:
        return self.total_allocated_days - self.used_days - self.reserved_pending_days
