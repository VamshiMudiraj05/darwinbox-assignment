from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.enums import ExpenseCategory
from app.schemas.leave import AuditLogResponse, LeaveEmployeeSummary


def _parse_positive_decimal(value: Any) -> Decimal:
    if isinstance(value, bool):
        raise ValueError("Amount must be a positive numeric value.")
    try:
        dec = value if isinstance(value, Decimal) else Decimal(str(value).replace(",", "").strip())
    except (InvalidOperation, ValueError) as exc:
        raise ValueError("Amount must be a valid decimal number.") from exc
    if not dec.is_finite():
        raise ValueError("Amount must be a valid finite decimal number.")
    normalized = dec.quantize(Decimal("0.01"))
    if normalized != dec:
        raise ValueError("Expense amount must have at most 2 decimal places (paise precision).")
    if normalized <= Decimal("0"):
        raise ValueError("Expense amount must be greater than zero.")
    return normalized


class ExtractedLineItem(BaseModel):
    """Strict AI/fallback extracted line item containing only category, date, and amount."""

    model_config = ConfigDict(extra="forbid")

    category: ExpenseCategory
    expense_date: date
    amount: Decimal

    @field_validator("amount", mode="before")
    @classmethod
    def validate_amount(cls, value: Any) -> Decimal:
        return _parse_positive_decimal(value)


class ModelExtractionSchema(BaseModel):
    """Strict schema enforced on all untrusted AI and fallback extraction outputs."""

    model_config = ConfigDict(extra="forbid")

    items: list[ExtractedLineItem] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    clarification_required: bool = False


class ExpenseExtractRequest(BaseModel):
    """Plain-English expense text submitted for structured extraction preview."""

    model_config = ConfigDict(extra="forbid")

    description: str = Field(..., min_length=3, max_length=2000)

    @field_validator("description")
    @classmethod
    def clean_description(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 3:
            raise ValueError("Please enter an expense description of at least 3 characters.")
        return cleaned


class ExtractedLineItemPreview(BaseModel):
    """Backend-enriched extracted item shown to the employee for confirmation."""

    category: ExpenseCategory
    expense_date: date
    amount_inr: str
    amount_paise: int


class ExpenseExtractResponse(BaseModel):
    """Preview response combining untrusted extraction with deterministic policy pre-check."""

    items: list[ExtractedLineItemPreview] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    clarification_required: bool
    extractor_used: str
    total_amount_paise: int = 0
    total_amount_inr: str = "INR 0.00"
    policy_preview_valid: bool = False
    policy_preview_message: str | None = None
    expected_approval_path: str | None = None


class ConfirmedExpenseItemInput(BaseModel):
    """Confirmed structured line item submitted by the employee."""

    model_config = ConfigDict(extra="forbid")

    category: ExpenseCategory
    expense_date: date
    amount: Decimal
    description: str | None = Field(default=None, max_length=255)

    @field_validator("amount", mode="before")
    @classmethod
    def validate_amount(cls, value: Any) -> Decimal:
        return _parse_positive_decimal(value)


class ExpenseSubmitRequest(BaseModel):
    """Final expense claim submission payload validated independently on the backend."""

    model_config = ConfigDict(extra="forbid")

    original_description: str = Field(..., min_length=3, max_length=2000)
    items: list[ConfirmedExpenseItemInput] = Field(..., min_length=1, max_length=50)

    @field_validator("original_description")
    @classmethod
    def clean_description(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 3:
            raise ValueError("Original expense description must be at least 3 characters.")
        return cleaned


class ExpenseDecisionRequest(BaseModel):
    """Optional manager remarks when approving or rejecting a pending expense claim."""

    model_config = ConfigDict(extra="forbid")

    manager_remarks: str | None = Field(default=None, max_length=1000)

    @field_validator("manager_remarks")
    @classmethod
    def normalize_remarks(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class ExpenseLineItemResponse(BaseModel):
    """Persisted expense line item returned by claim endpoints."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    category: str
    expense_date: date
    amount_paise: int
    amount_inr: str
    description: str | None = None


class ExpenseClaimResponse(BaseModel):
    """Persisted expense claim with line items and deterministic policy summary."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    employee_id: str
    employee: LeaveEmployeeSummary | None = None
    original_description: str
    total_amount_paise: int
    total_amount_inr: str
    currency: str
    status: str
    policy_validation_result: dict[str, Any] | None = None
    approval_method: str
    manager_remarks: str | None = None
    reviewed_by: str | None = None
    submitted_at: datetime
    reviewed_at: datetime | None = None
    line_items: list[ExpenseLineItemResponse] = Field(default_factory=list)


class ExpenseClaimDetailResponse(ExpenseClaimResponse):
    """Expense claim details including chronological audit trail."""

    audit_logs: list[AuditLogResponse] = Field(default_factory=list)
