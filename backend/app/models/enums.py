from enum import StrEnum


class UserRole(StrEnum):
    EMPLOYEE = "EMPLOYEE"
    MANAGER = "MANAGER"


class LeaveType(StrEnum):
    ANNUAL = "ANNUAL"
    SICK = "SICK"
    CASUAL = "CASUAL"
    UNPAID = "UNPAID"


class RequestStatus(StrEnum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class ExpenseCategory(StrEnum):
    FOOD = "FOOD"
    TRAVEL = "TRAVEL"


class ApprovalMethod(StrEnum):
    PENDING = "PENDING"
    AUTO = "AUTO"
    MANAGER = "MANAGER"


class AuditRequestType(StrEnum):
    LEAVE = "LEAVE"
    EXPENSE = "EXPENSE"


class AuditActorType(StrEnum):
    USER = "USER"
    SYSTEM = "SYSTEM"
