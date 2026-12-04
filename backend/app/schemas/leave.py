from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.enums import LeaveType
from app.schemas.auth import LeaveBalanceSummary


class LeavePreviewRequest(BaseModel):
    """Date range payload for previewing working days before submission."""

    model_config = ConfigDict(extra="forbid")

    start_date: date
    end_date: date


class LeavePreviewResponse(BaseModel):
    """Backend-computed working-day breakdown and balance pre-check."""

    start_date: date
    end_date: date
    total_calendar_days: int
    working_days: int
    weekend_days: int
    is_valid: bool
    validation_message: str | None = None
    available_balance_days: int | None = None


class LeaveSubmitRequest(BaseModel):
    """Payload to submit a leave request. Any client-supplied day counts are ignored."""

    start_date: date
    end_date: date
    leave_type: LeaveType
    reason: str = Field(..., min_length=3, max_length=1000)

    @field_validator("reason")
    @classmethod
    def normalize_reason(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 3:
            raise ValueError("Please provide a clear reason of at least 3 characters.")
        return cleaned


class LeaveDecisionRequest(BaseModel):
    """Optional manager remarks when approving or rejecting a leave request."""

    manager_remarks: str | None = Field(default=None, max_length=1000)

    @field_validator("manager_remarks")
    @classmethod
    def normalize_remarks(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class LeaveEmployeeSummary(BaseModel):
    """Lightweight employee metadata returned on leave requests."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    employee_id: str
    full_name: str
    department: str
    designation: str


class AuditLogResponse(BaseModel):
    """Serialized audit trail record."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    request_type: str
    request_id: str
    actor_id: str | None = None
    actor_type: str
    actor_name: str | None = None
    employee_code: str | None = None
    employee_name: str | None = None
    action: str
    previous_status: str | None = None
    new_status: str
    reason: str | None = None
    created_at: datetime


class LeaveRequestResponse(BaseModel):
    """Leave request payload returned by list, submit, and decision endpoints."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    employee_id: str
    employee: LeaveEmployeeSummary | None = None
    start_date: date
    end_date: date
    leave_type: str
    calculated_working_days: int
    reason: str
    status: str
    manager_remarks: str | None = None
    reviewed_by: str | None = None
    submitted_at: datetime
    reviewed_at: datetime | None = None


class LeaveRequestDetailResponse(LeaveRequestResponse):
    """Leave request details including employee balance and chronological audit trail."""

    employee_balance: LeaveBalanceSummary | None = None
    audit_logs: list[AuditLogResponse] = Field(default_factory=list)
