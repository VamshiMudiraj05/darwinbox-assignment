from datetime import date, datetime
from typing import TYPE_CHECKING

from sqlalchemy import BigInteger, CheckConstraint, Date, DateTime, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import UUIDPrimaryKeyMixin, utc_now

if TYPE_CHECKING:
    from app.models.expense_claim import ExpenseClaim


class ExpenseLineItem(UUIDPrimaryKeyMixin, Base):
    """Individual categorized line item belonging to an expense claim (in integer paise)."""

    __tablename__ = "expense_line_items"
    __table_args__ = (
        CheckConstraint("category IN ('FOOD', 'TRAVEL')", name="ck_expense_line_items_category"),
        CheckConstraint("amount_paise > 0", name="ck_expense_line_items_positive_amount"),
        Index("ix_expense_line_items_claim_date", "claim_id", "expense_date"),
    )

    claim_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("expense_claims.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    category: Mapped[str] = mapped_column(String(16), nullable=False)
    expense_date: Mapped[date] = mapped_column(Date, nullable=False)
    amount_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    description: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )

    claim: Mapped["ExpenseClaim"] = relationship("ExpenseClaim", back_populates="line_items")
