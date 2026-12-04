from datetime import date

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.db.seed import DEMO_PASSWORD, seed_demo_data
from app.models import LeaveBalance, User, UserRole


def _auth_headers(client: TestClient, email: str) -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": DEMO_PASSWORD})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_rejection_requires_reason_for_leave_and_expense(
    client: TestClient,
    db_session: Session,
) -> None:
    seed_demo_data(db_session)
    mgr_headers = _auth_headers(client, "priya.nair@policyflow.demo")

    pending_leaves = client.get("/api/v1/leaves/pending", headers=mgr_headers).json()
    leave_id = pending_leaves[0]["id"]

    empty_leave_reject = client.post(
        f"/api/v1/leaves/{leave_id}/reject",
        headers=mgr_headers,
        json={"manager_remarks": "   "},
    )
    assert empty_leave_reject.status_code == 422
    assert empty_leave_reject.json()["error"]["code"] == "REJECTION_REASON_REQUIRED"

    pending_expenses = client.get("/api/v1/expenses/pending", headers=mgr_headers).json()
    claim_id = pending_expenses[0]["id"]

    empty_expense_reject = client.post(
        f"/api/v1/expenses/{claim_id}/reject",
        headers=mgr_headers,
    )
    assert empty_expense_reject.status_code == 422
    assert empty_expense_reject.json()["error"]["code"] == "REJECTION_REASON_REQUIRED"


def test_leave_detail_includes_employee_balance_and_team_filters_enforce_rbac(
    client: TestClient,
    db_session: Session,
) -> None:
    seed_demo_data(db_session)
    mgr_headers = _auth_headers(client, "priya.nair@policyflow.demo")
    aarav = db_session.query(User).filter(User.employee_id == "EMP-001").one()

    # Create unassigned employee under another manager
    other_mgr = User(
        employee_id="MGR-002",
        full_name="Vikram Rao",
        email="vikram.rao@policyflow.demo",
        password_hash=hash_password(DEMO_PASSWORD),
        role=UserRole.MANAGER.value,
        department="Operations",
        designation="Operations Manager",
    )
    db_session.add(other_mgr)
    db_session.flush()
    unassigned = User(
        employee_id="EMP-004",
        full_name="Kiran Joshi",
        email="kiran.joshi@policyflow.demo",
        password_hash=hash_password(DEMO_PASSWORD),
        role=UserRole.EMPLOYEE.value,
        department="Operations",
        designation="Ops Analyst",
        manager_id=other_mgr.id,
    )
    db_session.add(unassigned)
    db_session.flush()
    db_session.add(
        LeaveBalance(
            employee_id=unassigned.id,
            total_allocated_days=12,
            used_days=0,
            reserved_pending_days=0,
        )
    )
    db_session.commit()

    # Leave detail exposes employee_balance
    pending_leaves = client.get("/api/v1/leaves/pending", headers=mgr_headers).json()
    aarav_leave = next(item for item in pending_leaves if item["employee_id"] == aarav.id)
    detail = client.get(f"/api/v1/leaves/{aarav_leave['id']}", headers=mgr_headers).json()
    assert detail["employee_balance"]["total_allocated_days"] == 20
    assert detail["employee_balance"]["available_days"] == 15

    # Filtering team leaves/expenses by assigned employee works
    emp_leaves = client.get(
        f"/api/v1/leaves/team?employee_id={aarav.id}",
        headers=mgr_headers,
    )
    assert emp_leaves.status_code == 200
    assert all(row["employee_id"] == aarav.id for row in emp_leaves.json())

    # Filtering by unassigned employee is blocked (403)
    forbidden_leaves = client.get(
        f"/api/v1/leaves/team?employee_id={unassigned.id}",
        headers=mgr_headers,
    )
    assert forbidden_leaves.status_code == 403

    forbidden_expenses = client.get(
        f"/api/v1/expenses/team?employee_id={unassigned.id}",
        headers=mgr_headers,
    )
    assert forbidden_expenses.status_code == 403


def test_manager_audit_trail_endpoint_is_scoped_and_filterable(
    client: TestClient,
    db_session: Session,
) -> None:
    seed_demo_data(db_session)
    emp_headers = _auth_headers(client, "aarav.sharma@policyflow.demo")
    mgr_headers = _auth_headers(client, "priya.nair@policyflow.demo")

    # Employee cannot access manager audit trail endpoint
    emp_attempt = client.get("/api/v1/audit", headers=emp_headers)
    assert emp_attempt.status_code == 403

    # Second manager with no reports sees empty audit trail
    other_mgr = User(
        employee_id="MGR-002",
        full_name="Vikram Rao",
        email="vikram.rao@policyflow.demo",
        password_hash=hash_password(DEMO_PASSWORD),
        role=UserRole.MANAGER.value,
        department="Operations",
        designation="Operations Manager",
    )
    db_session.add(other_mgr)
    db_session.commit()
    other_headers = _auth_headers(client, other_mgr.email)

    other_audit = client.get("/api/v1/audit", headers=other_headers)
    assert other_audit.status_code == 200
    assert other_audit.json() == []

    # Assigned manager sees team audits including SYSTEM auto-approval
    all_audit = client.get("/api/v1/audit", headers=mgr_headers)
    assert all_audit.status_code == 200
    records = all_audit.json()
    assert len(records) == 11
    assert any(r["actor_type"] == "SYSTEM" and r["action"] == "AUTO_APPROVED" for r in records)
    assert any(r["actor_type"] == "USER" and r["employee_code"] == "EMP-001" for r in records)

    # Filter by request_type and status
    expense_approved = client.get(
        "/api/v1/audit?request_type=EXPENSE&status=APPROVED",
        headers=mgr_headers,
    ).json()
    assert len(expense_approved) >= 1
    assert all(
        r["request_type"] == "EXPENSE" and r["new_status"] == "APPROVED"
        for r in expense_approved
    )

    # Filter by future date range returns empty cleanly
    future_date = date(2099, 1, 1).isoformat()
    empty_range = client.get(
        f"/api/v1/audit?date_from={future_date}",
        headers=mgr_headers,
    ).json()
    assert empty_range == []
