from typing import TYPE_CHECKING

from sqlalchemy import Boolean, CheckConstraint, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import UserRole

if TYPE_CHECKING:
    from app.models.expense_claim import ExpenseClaim
    from app.models.leave_balance import LeaveBalance
    from app.models.leave_request import LeaveRequest


class User(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Enterprise employee or manager user account."""

    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role IN ('EMPLOYEE', 'MANAGER')", name="ck_users_valid_role"),
        CheckConstraint("manager_id IS NULL OR manager_id != id", name="ck_users_no_self_manager"),
        Index("ix_users_role_active", "role", "is_active"),
    )

    employee_id: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(
        String(16),
        default=UserRole.EMPLOYEE.value,
        index=True,
        nullable=False,
    )
    department: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
    designation: Mapped[str] = mapped_column(String(100), nullable=False)
    manager_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    manager: Mapped["User | None"] = relationship(
        "User",
        remote_side="User.id",
        back_populates="direct_reports",
        foreign_keys=[manager_id],
    )
    direct_reports: Mapped[list["User"]] = relationship(
        "User",
        back_populates="manager",
        foreign_keys=[manager_id],
    )
    leave_balance: Mapped["LeaveBalance | None"] = relationship(
        "LeaveBalance",
        back_populates="employee",
        uselist=False,
        cascade="all, delete-orphan",
    )
    leave_requests: Mapped[list["LeaveRequest"]] = relationship(
        "LeaveRequest",
        back_populates="employee",
        foreign_keys="LeaveRequest.employee_id",
        cascade="all, delete-orphan",
    )
    expense_claims: Mapped[list["ExpenseClaim"]] = relationship(
        "ExpenseClaim",
        back_populates="employee",
        foreign_keys="ExpenseClaim.employee_id",
        cascade="all, delete-orphan",
    )
