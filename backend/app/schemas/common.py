from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class ErrorDetail(BaseModel):
    """Structured field-level or rule-level error metadata."""

    field: str | None = None
    issue: str
    type: str | None = None


class ErrorBody(BaseModel):
    """Standardized API error payload."""

    code: str
    message: str
    details: list[ErrorDetail] = Field(default_factory=list)
    request_id: str | None = None


class ErrorResponse(BaseModel):
    """Top-level error envelope returned for all failed API requests."""

    success: Literal[False] = False
    error: ErrorBody


class HealthCheckResponse(BaseModel):
    """Response schema for the service health-check endpoint."""

    status: Literal["healthy", "degraded"]
    service: str
    version: str
    environment: str
    database: Literal["connected", "disconnected"]
    timestamp: datetime
