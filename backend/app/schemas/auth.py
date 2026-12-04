from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, computed_field, field_validator


class LeaveBalanceSummary(BaseModel):
    """Read-only leave balance summary attached to a user profile."""

    model_config = ConfigDict(from_attributes=True)

    total_allocated_days: int
    used_days: int
    reserved_pending_days: int
    updated_at: datetime

    @computed_field
    @property
    def available_days(self) -> int:
        return self.total_allocated_days - self.used_days - self.reserved_pending_days


class UserProfile(BaseModel):
    """Public-safe authenticated user profile."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    employee_id: str
    full_name: str
    email: str
    role: str
    department: str
    designation: str
    manager_id: str | None = None
    is_active: bool
    created_at: datetime
    updated_at: datetime
    leave_balance: LeaveBalanceSummary | None = None


class LoginRequest(BaseModel):
    """Email and password login payload."""

    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email_format(cls, value: str) -> str:
        normalized = value.strip().lower()
        if "@" not in normalized or normalized.startswith("@") or normalized.endswith("@"):
            raise ValueError("A valid email address is required")
        local, _, domain = normalized.partition("@")
        if not local or "." not in domain:
            raise ValueError("A valid email address is required")
        return normalized


class LoginResponse(BaseModel):
    """JWT access token response paired with the authenticated user's profile."""

    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserProfile
