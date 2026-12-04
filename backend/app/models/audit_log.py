from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import UUIDPrimaryKeyMixin, utc_now
from app.models.enums import AuditActorType

if TYPE_CHECKING:
    from app.models.user import User


class AuditLog(UUIDPrimaryKeyMixin, Base):
    """Immutable audit record tracking every request creation and status transition."""

    __tablename__ = "audit_logs"
    __table_args__ = (
        CheckConstraint(
            "request_type IN ('LEAVE', 'EXPENSE')",
            name="ck_audit_logs_valid_request_type",
        ),
        CheckConstraint(
            "actor_type IN ('USER', 'SYSTEM')",
            name="ck_audit_logs_valid_actor_type",
        ),
        CheckConstraint(
            "(actor_type = 'SYSTEM' AND actor_id IS NULL) OR "
            "(actor_type = 'USER' AND actor_id IS NOT NULL)",
            name="ck_audit_logs_actor_consistency",
        ),
        Index("ix_audit_logs_request_lookup", "request_type", "request_id", "created_at"),
    )

    request_type: Mapped[str] = mapped_column(String(16), index=True, nullable=False)
    request_id: Mapped[str] = mapped_column(String(36), index=True, nullable=False)
    actor_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    actor_type: Mapped[str] = mapped_column(
        String(16),
        default=AuditActorType.USER.value,
        nullable=False,
    )
    action: Mapped[str] = mapped_column(String(64), nullable=False)
    previous_status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    new_status: Mapped[str] = mapped_column(String(32), nullable=False)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        index=True,
        nullable=False,
    )

    actor: Mapped["User | None"] = relationship("User", foreign_keys=[actor_id])
