from datetime import date
from decimal import Decimal

import pytest
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import verify_password
from app.db.seed import DEMO_PASSWORD, seed_demo_data
from app.models import (
    AuditActorType,
    AuditLog,
    AuditRequestType,
    ExpenseClaim,
    ExpenseLineItem,
    LeaveBalance,
    LeaveRequest,
    LeaveType,
    RequestStatus,
    User,
    UserRole,
)
from app.utils.money import format_inr, paise_to_rupees, rupees_to_paise


def test_money_conversion_uses_exact_integer_paise() -> None:
    assert rupees_to_paise("1500.00") == 150000
    assert rupees_to_paise(Decimal("2500.50")) == 250050
    assert paise_to_rupees(150000) == Decimal("1500.00")
    assert format_inr(150000) == "INR 1,500.00"

    with pytest.raises(TypeError):
        rupees_to_paise(1500.0)  # type: ignore[arg-type]


def test_seed_demo_data_is_idempotent_and_preserves_existing_users(db_session: Session) -> None:
    first_run = seed_demo_data(db_session)
    assert first_run == {
        "users_created": 4,
        "leave_balances_created": 4,
        "leave_requests_created": 4,
        "expense_claims_created": 3,
        "audit_logs_created": 11,
    }

    # Modify a user's full_name to ensure a second seed run never overwrites existing data
    aarav = db_session.query(User).filter(User.employee_id == "EMP-001").one()
    aarav.full_name = "Aarav Sharma (Modified)"
    db_session.commit()

    second_run = seed_demo_data(db_session)
    assert second_run == {
        "users_created": 0,
        "leave_balances_created": 0,
        "leave_requests_created": 0,
        "expense_claims_created": 0,
        "audit_logs_created": 0,
    }

    db_session.refresh(aarav)
    assert aarav.full_name == "Aarav Sharma (Modified)"
    assert verify_password(DEMO_PASSWORD, aarav.password_hash)

    # Verify manager + 3 distinct departments + request statuses + audit logs
    employees = db_session.query(User).filter(User.role == UserRole.EMPLOYEE.value).all()
    assert len(employees) == 3
    assert len({emp.department for emp in employees}) == 3

    statuses = {lr.status for lr in db_session.query(LeaveRequest).all()}
    assert statuses == {
        RequestStatus.PENDING.value,
        RequestStatus.APPROVED.value,
        RequestStatus.REJECTED.value,
    }

    system_audits = (
        db_session.query(AuditLog)
        .filter(AuditLog.actor_type == AuditActorType.SYSTEM.value)
        .all()
    )
    assert len(system_audits) >= 1
    assert system_audits[0].actor_id is None


def test_database_check_constraints_reject_invalid_values(db_session: Session) -> None:
    user = User(
        employee_id="EMP-999",
        full_name="Test Employee",
        email="test.emp@policyflow.demo",
        password_hash="hashed",
        role=UserRole.EMPLOYEE.value,
        department="QA",
        designation="QA Engineer",
    )
    db_session.add(user)
    db_session.flush()

    # Negative/zero leave working days blocked at DB level
    bad_leave = LeaveRequest(
        employee_id=user.id,
        start_date=date(2026, 12, 10),
        end_date=date(2026, 12, 11),
        leave_type=LeaveType.ANNUAL.value,
        calculated_working_days=0,
        reason="Invalid zero day leave",
    )
    db_session.add(bad_leave)
    with pytest.raises(IntegrityError):
        db_session.flush()
    db_session.rollback()

    # Over-allocated leave balance blocked at DB level
    db_session.add(user)
    db_session.flush()
    bad_balance = LeaveBalance(
        employee_id=user.id,
        total_allocated_days=10,
        used_days=8,
        reserved_pending_days=3,
    )
    db_session.add(bad_balance)
    with pytest.raises(IntegrityError):
        db_session.flush()
    db_session.rollback()

    # Invalid expense category or non-positive paise blocked at DB level
    db_session.add(user)
    db_session.flush()
    claim = ExpenseClaim(
        employee_id=user.id,
        original_description="Test claim",
        total_amount_paise=50000,
    )
    db_session.add(claim)
    db_session.flush()
    bad_item = ExpenseLineItem(
        claim_id=claim.id,
        category="ENTERTAINMENT",
        expense_date=date(2026, 12, 1),
        amount_paise=50000,
    )
    db_session.add(bad_item)
    with pytest.raises(IntegrityError):
        db_session.flush()
    db_session.rollback()

    # SYSTEM audit log with non-null actor_id blocked at DB level
    db_session.add(user)
    db_session.flush()
    bad_audit = AuditLog(
        request_type=AuditRequestType.EXPENSE.value,
        request_id="req-1",
        actor_id=user.id,
        actor_type=AuditActorType.SYSTEM.value,
        action="AUTO_APPROVED",
        previous_status=RequestStatus.PENDING.value,
        new_status=RequestStatus.APPROVED.value,
    )
    db_session.add(bad_audit)
    with pytest.raises(IntegrityError):
        db_session.flush()
    db_session.rollback()
