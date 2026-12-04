import uuid
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import SessionLocal
from app.core.logging import get_logger
from app.core.security import hash_password
from app.models import (
    ApprovalMethod,
    AuditActorType,
    AuditLog,
    AuditRequestType,
    ExpenseCategory,
    ExpenseClaim,
    ExpenseLineItem,
    LeaveBalance,
    LeaveRequest,
    LeaveType,
    RequestStatus,
    User,
    UserRole,
)

logger = get_logger("app.db.seed")

# Deterministic namespace for idempotent seed records
SEED_NAMESPACE = uuid.UUID("8b2d7a9e-4c11-4f32-9a1e-1d0b7c8e9001")

DEMO_PASSWORD = "Password@123"


def _seed_uuid(key: str) -> str:
    return str(uuid.uuid5(SEED_NAMESPACE, key))


def seed_demo_data(db: Session) -> dict[str, int]:
    """Populate realistic demo users, balances, requests, and audit logs idempotently.

    Never overwrites or resets existing user records if they already exist.
    """
    summary = {
        "users_created": 0,
        "leave_balances_created": 0,
        "leave_requests_created": 0,
        "expense_claims_created": 0,
        "audit_logs_created": 0,
    }

    now = datetime.now(UTC)

    # 1. Manager + 3 Employees from different departments
    manager_id = _seed_uuid("user:MGR-001")
    emp_eng_id = _seed_uuid("user:EMP-001")
    emp_prod_id = _seed_uuid("user:EMP-002")
    emp_fin_id = _seed_uuid("user:EMP-003")

    users_spec = [
        {
            "id": manager_id,
            "employee_id": "MGR-001",
            "full_name": "Priya Nair",
            "email": "priya.nair@policyflow.demo",
            "role": UserRole.MANAGER.value,
            "department": "Engineering",
            "designation": "Engineering Manager",
            "manager_id": None,
        },
        {
            "id": emp_eng_id,
            "employee_id": "EMP-001",
            "full_name": "Aarav Sharma",
            "email": "aarav.sharma@policyflow.demo",
            "role": UserRole.EMPLOYEE.value,
            "department": "Engineering",
            "designation": "Senior Software Engineer",
            "manager_id": manager_id,
        },
        {
            "id": emp_prod_id,
            "employee_id": "EMP-002",
            "full_name": "Meera Krishnan",
            "email": "meera.krishnan@policyflow.demo",
            "role": UserRole.EMPLOYEE.value,
            "department": "Product",
            "designation": "Product Analyst",
            "manager_id": manager_id,
        },
        {
            "id": emp_fin_id,
            "employee_id": "EMP-003",
            "full_name": "Rohan Verma",
            "email": "rohan.verma@policyflow.demo",
            "role": UserRole.EMPLOYEE.value,
            "department": "Finance",
            "designation": "Financial Operations Specialist",
            "manager_id": manager_id,
        },
    ]

    for spec in users_spec:
        existing = db.scalar(
            select(User).where(
                (User.id == spec["id"])
                | (User.email == spec["email"])
                | (User.employee_id == spec["employee_id"])
            )
        )
        if existing is None:
            db.add(
                User(
                    id=spec["id"],
                    employee_id=spec["employee_id"],
                    full_name=spec["full_name"],
                    email=spec["email"],
                    password_hash=hash_password(DEMO_PASSWORD),
                    role=spec["role"],
                    department=spec["department"],
                    designation=spec["designation"],
                    manager_id=spec["manager_id"],
                    is_active=True,
                )
            )
            summary["users_created"] += 1
    db.flush()

    # 2. Leave Balances (different allocations matching sample approved/pending requests)
    balances_spec = [
        {
            "id": _seed_uuid("balance:MGR-001"),
            "employee_id": manager_id,
            "total_allocated_days": 24,
            "used_days": 2,
            "reserved_pending_days": 0,
        },
        {
            "id": _seed_uuid("balance:EMP-001"),
            "employee_id": emp_eng_id,
            "total_allocated_days": 20,
            "used_days": 3,
            "reserved_pending_days": 2,
        },
        {
            "id": _seed_uuid("balance:EMP-002"),
            "employee_id": emp_prod_id,
            "total_allocated_days": 18,
            "used_days": 0,
            "reserved_pending_days": 0,
        },
        {
            "id": _seed_uuid("balance:EMP-003"),
            "employee_id": emp_fin_id,
            "total_allocated_days": 15,
            "used_days": 0,
            "reserved_pending_days": 1,
        },
    ]

    for spec in balances_spec:
        existing_balance = db.scalar(
            select(LeaveBalance).where(LeaveBalance.employee_id == spec["employee_id"])
        )
        if existing_balance is None:
            db.add(LeaveBalance(**spec))
            summary["leave_balances_created"] += 1
    db.flush()

    # 3. Sample Leave Requests (APPROVED, PENDING, REJECTED)
    leave_approved_id = _seed_uuid("leave:EMP-001:approved")
    leave_pending_eng_id = _seed_uuid("leave:EMP-001:pending")
    leave_rejected_prod_id = _seed_uuid("leave:EMP-002:rejected")
    leave_pending_fin_id = _seed_uuid("leave:EMP-003:pending")

    leave_requests_spec = [
        {
            "id": leave_approved_id,
            "employee_id": emp_eng_id,
            "start_date": date(2026, 11, 16),
            "end_date": date(2026, 11, 18),
            "leave_type": LeaveType.ANNUAL.value,
            "calculated_working_days": 3,
            "reason": "Family function in Bengaluru",
            "status": RequestStatus.APPROVED.value,
            "manager_remarks": "Approved. Handover documented in sprint board.",
            "reviewed_by": manager_id,
            "submitted_at": now - timedelta(days=18),
            "reviewed_at": now - timedelta(days=17),
        },
        {
            "id": leave_pending_eng_id,
            "employee_id": emp_eng_id,
            "start_date": date(2026, 12, 14),
            "end_date": date(2026, 12, 15),
            "leave_type": LeaveType.CASUAL.value,
            "calculated_working_days": 2,
            "reason": "Personal errands",
            "status": RequestStatus.PENDING.value,
            "manager_remarks": None,
            "reviewed_by": None,
            "submitted_at": now - timedelta(days=2),
            "reviewed_at": None,
        },
        {
            "id": leave_rejected_prod_id,
            "employee_id": emp_prod_id,
            "start_date": date(2026, 12, 7),
            "end_date": date(2026, 12, 10),
            "leave_type": LeaveType.ANNUAL.value,
            "calculated_working_days": 4,
            "reason": "Year-end travel",
            "status": RequestStatus.REJECTED.value,
            "manager_remarks": "Conflicts with Q4 product launch readiness review.",
            "reviewed_by": manager_id,
            "submitted_at": now - timedelta(days=6),
            "reviewed_at": now - timedelta(days=5),
        },
        {
            "id": leave_pending_fin_id,
            "employee_id": emp_fin_id,
            "start_date": date(2026, 12, 18),
            "end_date": date(2026, 12, 18),
            "leave_type": LeaveType.SICK.value,
            "calculated_working_days": 1,
            "reason": "Scheduled dental procedure",
            "status": RequestStatus.PENDING.value,
            "manager_remarks": None,
            "reviewed_by": None,
            "submitted_at": now - timedelta(days=1),
            "reviewed_at": None,
        },
    ]

    for spec in leave_requests_spec:
        if db.get(LeaveRequest, spec["id"]) is None:
            db.add(LeaveRequest(**spec))
            summary["leave_requests_created"] += 1
    db.flush()

    # 4. Sample Expense Claims (AUTO_APPROVED <= INR 1500, PENDING > INR 1500, REJECTED)
    expense_approved_id = _seed_uuid("expense:EMP-001:approved")
    expense_pending_id = _seed_uuid("expense:EMP-002:pending")
    expense_rejected_id = _seed_uuid("expense:EMP-003:rejected")

    expense_claims_spec = [
        {
            "claim": {
                "id": expense_approved_id,
                "employee_id": emp_eng_id,
                "original_description": "Airport cab INR 850 and lunch INR 400 on 2026-11-20",
                "total_amount_paise": 125000,
                "currency": "INR",
                "status": RequestStatus.APPROVED.value,
                "policy_validation_result": {
                    "passed": True,
                    "daily_cap_checks": "ALL_WITHIN_LIMIT",
                    "auto_approval_threshold_paise": 150000,
                },
                "approval_method": ApprovalMethod.AUTO.value,
                "manager_remarks": None,
                "reviewed_by": None,
                "submitted_at": now - timedelta(days=12),
                "reviewed_at": now - timedelta(days=12),
            },
            "items": [
                {
                    "id": _seed_uuid("expense_item:EMP-001:1"),
                    "category": ExpenseCategory.TRAVEL.value,
                    "expense_date": date(2026, 11, 20),
                    "amount_paise": 85000,
                    "description": "Airport cab",
                },
                {
                    "id": _seed_uuid("expense_item:EMP-001:2"),
                    "category": ExpenseCategory.FOOD.value,
                    "expense_date": date(2026, 11, 20),
                    "amount_paise": 40000,
                    "description": "Client site lunch",
                },
            ],
        },
        {
            "claim": {
                "id": expense_pending_id,
                "employee_id": emp_prod_id,
                "original_description": "Intercity train INR 2400 and dinner INR 800 on 2026-12-01",
                "total_amount_paise": 320000,
                "currency": "INR",
                "status": RequestStatus.PENDING.value,
                "policy_validation_result": {
                    "passed": True,
                    "daily_cap_checks": "ALL_WITHIN_LIMIT",
                    "requires_manager_approval": True,
                },
                "approval_method": ApprovalMethod.PENDING.value,
                "manager_remarks": None,
                "reviewed_by": None,
                "submitted_at": now - timedelta(days=2),
                "reviewed_at": None,
            },
            "items": [
                {
                    "id": _seed_uuid("expense_item:EMP-002:1"),
                    "category": ExpenseCategory.TRAVEL.value,
                    "expense_date": date(2026, 12, 1),
                    "amount_paise": 240000,
                    "description": "Intercity train ticket",
                },
                {
                    "id": _seed_uuid("expense_item:EMP-002:2"),
                    "category": ExpenseCategory.FOOD.value,
                    "expense_date": date(2026, 12, 1),
                    "amount_paise": 80000,
                    "description": "Evening meal",
                },
            ],
        },
        {
            "claim": {
                "id": expense_rejected_id,
                "employee_id": emp_fin_id,
                "original_description": "Cab travel INR 2100 and team snacks INR 650 on 2026-11-28",
                "total_amount_paise": 275000,
                "currency": "INR",
                "status": RequestStatus.REJECTED.value,
                "policy_validation_result": {
                    "passed": True,
                    "daily_cap_checks": "ALL_WITHIN_LIMIT",
                    "requires_manager_approval": True,
                },
                "approval_method": ApprovalMethod.MANAGER.value,
                "manager_remarks": "Missing client meeting project code on receipt.",
                "reviewed_by": manager_id,
                "submitted_at": now - timedelta(days=4),
                "reviewed_at": now - timedelta(days=3),
            },
            "items": [
                {
                    "id": _seed_uuid("expense_item:EMP-003:1"),
                    "category": ExpenseCategory.TRAVEL.value,
                    "expense_date": date(2026, 11, 28),
                    "amount_paise": 210000,
                    "description": "Cab travel",
                },
                {
                    "id": _seed_uuid("expense_item:EMP-003:2"),
                    "category": ExpenseCategory.FOOD.value,
                    "expense_date": date(2026, 11, 28),
                    "amount_paise": 65000,
                    "description": "Snacks",
                },
            ],
        },
    ]

    for entry in expense_claims_spec:
        claim_data = entry["claim"]
        if db.get(ExpenseClaim, claim_data["id"]) is None:
            claim = ExpenseClaim(**claim_data)
            db.add(claim)
            db.flush()
            for item_data in entry["items"]:
                db.add(ExpenseLineItem(claim_id=claim.id, **item_data))
            summary["expense_claims_created"] += 1
    db.flush()

    # 5. Corresponding Audit Logs
    audit_logs_spec = [
        {
            "id": _seed_uuid("audit:leave:EMP-001:approved:1"),
            "request_type": AuditRequestType.LEAVE.value,
            "request_id": leave_approved_id,
            "actor_id": emp_eng_id,
            "actor_type": AuditActorType.USER.value,
            "action": "SUBMITTED",
            "previous_status": None,
            "new_status": RequestStatus.PENDING.value,
            "reason": "Leave request submitted for 3 working days",
            "created_at": now - timedelta(days=18),
        },
        {
            "id": _seed_uuid("audit:leave:EMP-001:approved:2"),
            "request_type": AuditRequestType.LEAVE.value,
            "request_id": leave_approved_id,
            "actor_id": manager_id,
            "actor_type": AuditActorType.USER.value,
            "action": "MANAGER_APPROVED",
            "previous_status": RequestStatus.PENDING.value,
            "new_status": RequestStatus.APPROVED.value,
            "reason": "Approved. Handover documented in sprint board.",
            "created_at": now - timedelta(days=17),
        },
        {
            "id": _seed_uuid("audit:leave:EMP-001:pending:1"),
            "request_type": AuditRequestType.LEAVE.value,
            "request_id": leave_pending_eng_id,
            "actor_id": emp_eng_id,
            "actor_type": AuditActorType.USER.value,
            "action": "SUBMITTED",
            "previous_status": None,
            "new_status": RequestStatus.PENDING.value,
            "reason": "Leave request submitted for 2 working days",
            "created_at": now - timedelta(days=2),
        },
        {
            "id": _seed_uuid("audit:leave:EMP-002:rejected:1"),
            "request_type": AuditRequestType.LEAVE.value,
            "request_id": leave_rejected_prod_id,
            "actor_id": emp_prod_id,
            "actor_type": AuditActorType.USER.value,
            "action": "SUBMITTED",
            "previous_status": None,
            "new_status": RequestStatus.PENDING.value,
            "reason": "Leave request submitted for 4 working days",
            "created_at": now - timedelta(days=6),
        },
        {
            "id": _seed_uuid("audit:leave:EMP-002:rejected:2"),
            "request_type": AuditRequestType.LEAVE.value,
            "request_id": leave_rejected_prod_id,
            "actor_id": manager_id,
            "actor_type": AuditActorType.USER.value,
            "action": "MANAGER_REJECTED",
            "previous_status": RequestStatus.PENDING.value,
            "new_status": RequestStatus.REJECTED.value,
            "reason": "Conflicts with Q4 product launch readiness review.",
            "created_at": now - timedelta(days=5),
        },
        {
            "id": _seed_uuid("audit:leave:EMP-003:pending:1"),
            "request_type": AuditRequestType.LEAVE.value,
            "request_id": leave_pending_fin_id,
            "actor_id": emp_fin_id,
            "actor_type": AuditActorType.USER.value,
            "action": "SUBMITTED",
            "previous_status": None,
            "new_status": RequestStatus.PENDING.value,
            "reason": "Leave request submitted for 1 working day",
            "created_at": now - timedelta(days=1),
        },
        {
            "id": _seed_uuid("audit:expense:EMP-001:approved:1"),
            "request_type": AuditRequestType.EXPENSE.value,
            "request_id": expense_approved_id,
            "actor_id": emp_eng_id,
            "actor_type": AuditActorType.USER.value,
            "action": "SUBMITTED",
            "previous_status": None,
            "new_status": RequestStatus.PENDING.value,
            "reason": "Expense claim submitted for INR 1,250.00",
            "created_at": now - timedelta(days=12),
        },
        {
            "id": _seed_uuid("audit:expense:EMP-001:approved:2"),
            "request_type": AuditRequestType.EXPENSE.value,
            "request_id": expense_approved_id,
            "actor_id": None,
            "actor_type": AuditActorType.SYSTEM.value,
            "action": "AUTO_APPROVED",
            "previous_status": RequestStatus.PENDING.value,
            "new_status": RequestStatus.APPROVED.value,
            "reason": "Valid claim <= INR 1,500.00 auto-approved by policy engine",
            "created_at": now - timedelta(days=12) + timedelta(seconds=1),
        },
        {
            "id": _seed_uuid("audit:expense:EMP-002:pending:1"),
            "request_type": AuditRequestType.EXPENSE.value,
            "request_id": expense_pending_id,
            "actor_id": emp_prod_id,
            "actor_type": AuditActorType.USER.value,
            "action": "SUBMITTED",
            "previous_status": None,
            "new_status": RequestStatus.PENDING.value,
            "reason": "Expense claim submitted for INR 3,200.00 (requires manager approval)",
            "created_at": now - timedelta(days=2),
        },
        {
            "id": _seed_uuid("audit:expense:EMP-003:rejected:1"),
            "request_type": AuditRequestType.EXPENSE.value,
            "request_id": expense_rejected_id,
            "actor_id": emp_fin_id,
            "actor_type": AuditActorType.USER.value,
            "action": "SUBMITTED",
            "previous_status": None,
            "new_status": RequestStatus.PENDING.value,
            "reason": "Expense claim submitted for INR 2,750.00",
            "created_at": now - timedelta(days=4),
        },
        {
            "id": _seed_uuid("audit:expense:EMP-003:rejected:2"),
            "request_type": AuditRequestType.EXPENSE.value,
            "request_id": expense_rejected_id,
            "actor_id": manager_id,
            "actor_type": AuditActorType.USER.value,
            "action": "MANAGER_REJECTED",
            "previous_status": RequestStatus.PENDING.value,
            "new_status": RequestStatus.REJECTED.value,
            "reason": "Missing client meeting project code on receipt.",
            "created_at": now - timedelta(days=3),
        },
    ]

    for spec in audit_logs_spec:
        if db.get(AuditLog, spec["id"]) is None:
            db.add(AuditLog(**spec))
            summary["audit_logs_created"] += 1

    db.commit()
    return summary


def main() -> None:
    cfg = get_settings()
    if cfg.is_production and not cfg.enable_demo_seed:
        raise SystemExit(
            "Demo seeding is disabled in production by default to protect production data. "
            "Set ENABLE_DEMO_SEED=true explicitly if populating assessment demo accounts."
        )

    db = SessionLocal()
    try:
        summary = seed_demo_data(db)
        logger.info("Seed completed", extra={"extra_fields": summary})
        print(f"Seed completed: {summary}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
