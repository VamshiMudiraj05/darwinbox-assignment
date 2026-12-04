from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings
from app.core.database import Base, create_db_engine, get_db
from app.core.security import hash_password
from app.db.seed import DEMO_PASSWORD, seed_demo_data
from app.main import create_app
from app.models import (
    AuditRequestType,
    LeaveBalance,
    LeaveRequest,
    User,
    UserRole,
)
from app.repositories.audit_repository import AuditRepository


def _auth_headers(client: TestClient, email: str) -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": DEMO_PASSWORD})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_preview_and_submit_single_weekday_and_friday_to_monday(
    client: TestClient,
    db_session: Session,
) -> None:
    seed_demo_data(db_session)
    # Meera (EMP-002) has 18 available days (0 used, 0 reserved)
    headers = _auth_headers(client, "meera.krishnan@policyflow.demo")

    preview_res = client.post(
        "/api/v1/leaves/preview",
        headers=headers,
        json={"start_date": "2027-01-08", "end_date": "2027-01-11"},  # Fri-Mon
    )
    assert preview_res.status_code == 200
    preview = preview_res.json()
    assert preview["total_calendar_days"] == 4
    assert preview["working_days"] == 2
    assert preview["weekend_days"] == 2
    assert preview["is_valid"] is True

    # Attempt to spoof day count from client: backend must ignore it and compute 2
    submit_res = client.post(
        "/api/v1/leaves",
        headers=headers,
        json={
            "start_date": "2027-01-08",
            "end_date": "2027-01-11",
            "leave_type": "ANNUAL",
            "reason": "Extended weekend trip",
            "calculated_working_days": 1,
        },
    )
    assert submit_res.status_code == 201
    created = submit_res.json()
    assert created["calculated_working_days"] == 2
    assert created["status"] == "PENDING"

    # Single weekday (Wed 2027-01-13)
    single_res = client.post(
        "/api/v1/leaves",
        headers=headers,
        json={
            "start_date": "2027-01-13",
            "end_date": "2027-01-13",
            "leave_type": "CASUAL",
            "reason": "Personal appointment",
        },
    )
    assert single_res.status_code == 201
    assert single_res.json()["calculated_working_days"] == 1

    balance_res = client.get("/api/v1/leaves/balance", headers=headers)
    assert balance_res.status_code == 200
    assert balance_res.json()["reserved_pending_days"] == 3
    assert balance_res.json()["available_days"] == 15


def test_weekend_only_invalid_range_and_over_balance_are_blocked(
    client: TestClient,
    db_session: Session,
) -> None:
    seed_demo_data(db_session)
    headers = _auth_headers(client, "rohan.verma@policyflow.demo")
    # Rohan has 15 allocated, 1 reserved -> 14 available

    weekend_res = client.post(
        "/api/v1/leaves",
        headers=headers,
        json={
            "start_date": "2027-01-09",
            "end_date": "2027-01-10",
            "leave_type": "CASUAL",
            "reason": "Saturday Sunday test",
        },
    )
    assert weekend_res.status_code == 422
    assert weekend_res.json()["error"]["code"] == "ZERO_WORKING_DAYS"

    invalid_range_res = client.post(
        "/api/v1/leaves",
        headers=headers,
        json={
            "start_date": "2027-01-15",
            "end_date": "2027-01-12",
            "leave_type": "ANNUAL",
            "reason": "Reversed dates",
        },
    )
    assert invalid_range_res.status_code == 422
    assert invalid_range_res.json()["error"]["code"] == "INVALID_DATE_RANGE"

    # Request 15 working days (Mon Jan 4 to Fri Jan 22, 2027 = 15 weekdays) when 14 available
    over_res = client.post(
        "/api/v1/leaves",
        headers=headers,
        json={
            "start_date": "2027-01-04",
            "end_date": "2027-01-22",
            "leave_type": "ANNUAL",
            "reason": "Long vacation",
        },
    )
    assert over_res.status_code == 422
    assert over_res.json()["error"]["code"] == "INSUFFICIENT_LEAVE_BALANCE"


def test_exact_available_balance_and_multiple_pending_requests(
    client: TestClient,
    db_session: Session,
) -> None:
    seed_demo_data(db_session)
    # Set Meera's balance to 5 total days for exact boundary testing
    meera = db_session.query(User).filter(User.employee_id == "EMP-002").one()
    balance = db_session.query(LeaveBalance).filter(LeaveBalance.employee_id == meera.id).one()
    balance.total_allocated_days = 5
    balance.used_days = 0
    balance.reserved_pending_days = 0
    db_session.commit()

    headers = _auth_headers(client, meera.email)

    # 1st pending request: 3 days (Mon Jan 4 - Wed Jan 6, 2027) -> 2 remaining
    first = client.post(
        "/api/v1/leaves",
        headers=headers,
        json={
            "start_date": "2027-01-04",
            "end_date": "2027-01-06",
            "leave_type": "ANNUAL",
            "reason": "First block",
        },
    )
    assert first.status_code == 201

    # 2nd pending request exceeding remaining 2 days (3 days: Mon Jan 11 - Wed Jan 13) -> blocked
    too_much = client.post(
        "/api/v1/leaves",
        headers=headers,
        json={
            "start_date": "2027-01-11",
            "end_date": "2027-01-13",
            "leave_type": "ANNUAL",
            "reason": "Collectively exceeds available balance",
        },
    )
    assert too_much.status_code == 422
    assert too_much.json()["error"]["code"] == "INSUFFICIENT_LEAVE_BALANCE"

    # 2nd pending request using exact remaining 2 days (Mon Jan 11 - Tue Jan 12) -> succeeds
    exact = client.post(
        "/api/v1/leaves",
        headers=headers,
        json={
            "start_date": "2027-01-11",
            "end_date": "2027-01-12",
            "leave_type": "CASUAL",
            "reason": "Exact remaining balance",
        },
    )
    assert exact.status_code == 201

    bal = client.get("/api/v1/leaves/balance", headers=headers).json()
    assert bal["reserved_pending_days"] == 5
    assert bal["available_days"] == 0


def test_overlapping_requests_are_blocked(
    client: TestClient,
    db_session: Session,
) -> None:
    seed_demo_data(db_session)
    # Aarav has approved 2026-11-16..2026-11-18 and pending 2026-12-14..2026-12-15
    headers = _auth_headers(client, "aarav.sharma@policyflow.demo")

    overlap_approved = client.post(
        "/api/v1/leaves",
        headers=headers,
        json={
            "start_date": "2026-11-17",
            "end_date": "2026-11-19",
            "leave_type": "CASUAL",
            "reason": "Overlaps approved leave",
        },
    )
    assert overlap_approved.status_code == 409
    assert overlap_approved.json()["error"]["code"] == "OVERLAPPING_LEAVE_REQUEST"

    overlap_pending = client.post(
        "/api/v1/leaves",
        headers=headers,
        json={
            "start_date": "2026-12-15",
            "end_date": "2026-12-16",
            "leave_type": "CASUAL",
            "reason": "Overlaps pending leave",
        },
    )
    assert overlap_pending.status_code == 409
    assert overlap_pending.json()["error"]["code"] == "OVERLAPPING_LEAVE_REQUEST"


def test_approval_rejection_duplicate_decision_and_audit_trail(
    client: TestClient,
    db_session: Session,
) -> None:
    seed_demo_data(db_session)
    emp_headers = _auth_headers(client, "meera.krishnan@policyflow.demo")
    mgr_headers = _auth_headers(client, "priya.nair@policyflow.demo")

    # Submit 2 requests for Meera (18 total days)
    r1 = client.post(
        "/api/v1/leaves",
        headers=emp_headers,
        json={
            "start_date": "2027-02-01",
            "end_date": "2027-02-03",
            "leave_type": "ANNUAL",
            "reason": "To be approved",
        },
    ).json()
    r2 = client.post(
        "/api/v1/leaves",
        headers=emp_headers,
        json={
            "start_date": "2027-02-10",
            "end_date": "2027-02-11",
            "leave_type": "CASUAL",
            "reason": "To be rejected",
        },
    ).json()

    # Manager pending list includes both
    pending = client.get("/api/v1/leaves/pending", headers=mgr_headers).json()
    pending_ids = {item["id"] for item in pending}
    assert r1["id"] in pending_ids
    assert r2["id"] in pending_ids

    # Approve r1 -> reserved moves to used
    approve_res = client.post(
        f"/api/v1/leaves/{r1['id']}/approve",
        headers=mgr_headers,
        json={"manager_remarks": "Approved for Feb"},
    )
    assert approve_res.status_code == 200
    assert approve_res.json()["status"] == "APPROVED"

    # Duplicate approval -> 409 Conflict
    dup_approve = client.post(f"/api/v1/leaves/{r1['id']}/approve", headers=mgr_headers)
    assert dup_approve.status_code == 409
    assert dup_approve.json()["error"]["code"] == "LEAVE_ALREADY_PROCESSED"

    # Rejecting already-approved request -> 409 Conflict
    reject_after_approve = client.post(f"/api/v1/leaves/{r1['id']}/reject", headers=mgr_headers)
    assert reject_after_approve.status_code == 409

    # Reject r2 -> reserved days released back to available
    reject_res = client.post(
        f"/api/v1/leaves/{r2['id']}/reject",
        headers=mgr_headers,
        json={"manager_remarks": "Team coverage needed"},
    )
    assert reject_res.status_code == 200
    assert reject_res.json()["status"] == "REJECTED"

    bal = client.get("/api/v1/leaves/balance", headers=emp_headers).json()
    assert bal["used_days"] == 3
    assert bal["reserved_pending_days"] == 0
    assert bal["available_days"] == 15

    # Verify audit trail for both transitions
    detail_r1 = client.get(f"/api/v1/leaves/{r1['id']}", headers=emp_headers).json()
    assert [a["action"] for a in detail_r1["audit_logs"]] == ["SUBMITTED", "MANAGER_APPROVED"]

    audits_r2 = AuditRepository(db_session).list_for_request(AuditRequestType.LEAVE, r2["id"])
    assert [a.action for a in audits_r2] == ["SUBMITTED", "MANAGER_REJECTED"]


def test_unauthorized_manager_and_employee_actions_blocked(
    client: TestClient,
    db_session: Session,
) -> None:
    seed_demo_data(db_session)
    emp_headers = _auth_headers(client, "aarav.sharma@policyflow.demo")

    # Create unassigned second manager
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
    other_mgr_headers = _auth_headers(client, other_mgr.email)

    my_leaves = client.get("/api/v1/leaves/me", headers=emp_headers).json()
    pending_leave = next(item for item in my_leaves if item["status"] == "PENDING")

    # Employee cannot call approve/reject
    emp_approve = client.post(f"/api/v1/leaves/{pending_leave['id']}/approve", headers=emp_headers)
    assert emp_approve.status_code == 403

    # Unassigned manager cannot approve/reject another manager's direct report
    unassigned_approve = client.post(
        f"/api/v1/leaves/{pending_leave['id']}/approve",
        headers=other_mgr_headers,
    )
    assert unassigned_approve.status_code == 403
    assert unassigned_approve.json()["error"]["code"] == "FORBIDDEN_UNASSIGNED_EMPLOYEE"

    # Unassigned manager's pending queue must not include Aarav's request
    other_pending = client.get("/api/v1/leaves/pending", headers=other_mgr_headers).json()
    assert other_pending == []


def test_concurrent_leave_submissions_and_approvals_are_race_safe(tmp_path: Path) -> None:
    """Verify multi-threaded concurrent requests never over-reserve balance or double-approve."""
    db_file = tmp_path / "concurrent_leave.db"
    settings = Settings(database_url=f"sqlite:///{db_file.as_posix()}", environment="test")
    engine = create_db_engine(settings)
    Base.metadata.create_all(bind=engine)
    ConcurrentSession = sessionmaker(
        bind=engine,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
    )

    with ConcurrentSession() as db:
        seed_demo_data(db)
        # Set Meera's balance to exactly 3 days so only ONE 3-day request can succeed
        meera = db.query(User).filter(User.employee_id == "EMP-002").one()
        bal = db.query(LeaveBalance).filter(LeaveBalance.employee_id == meera.id).one()
        bal.total_allocated_days = 3
        bal.used_days = 0
        bal.reserved_pending_days = 0
        db.commit()

    app = create_app()

    def override_get_db():
        session = ConcurrentSession()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as client:
        emp_headers = _auth_headers(client, "meera.krishnan@policyflow.demo")
        mgr_headers = _auth_headers(client, "priya.nair@policyflow.demo")

        payloads = [
            {
                "start_date": "2027-03-01",
                "end_date": "2027-03-03",
                "leave_type": "ANNUAL",
                "reason": "Concurrent request A",
            },
            {
                "start_date": "2027-03-08",
                "end_date": "2027-03-10",
                "leave_type": "ANNUAL",
                "reason": "Concurrent request B",
            },
        ]

        def submit_one(body: dict[str, str]) -> int:
            with TestClient(app) as thread_client:
                res = thread_client.post("/api/v1/leaves", headers=emp_headers, json=body)
                return res.status_code

        with ThreadPoolExecutor(max_workers=2) as pool:
            submit_statuses = list(pool.map(submit_one, payloads))

        assert sorted(submit_statuses) == [201, 422]

        with ConcurrentSession() as db:
            meera = db.query(User).filter(User.employee_id == "EMP-002").one()
            bal = db.query(LeaveBalance).filter(LeaveBalance.employee_id == meera.id).one()
            assert bal.reserved_pending_days == 3
            assert bal.available_days == 0
            pending_req = (
                db.query(LeaveRequest)
                .filter(LeaveRequest.employee_id == meera.id, LeaveRequest.status == "PENDING")
                .one()
            )
            leave_id = pending_req.id

        # Concurrent duplicate approvals on the same pending request
        def approve_once(_: int) -> int:
            with TestClient(app) as thread_client:
                res = thread_client.post(f"/api/v1/leaves/{leave_id}/approve", headers=mgr_headers)
                return res.status_code

        with ThreadPoolExecutor(max_workers=2) as pool:
            approve_statuses = list(pool.map(approve_once, [1, 2]))

        assert sorted(approve_statuses) == [200, 409]

        with ConcurrentSession() as db:
            meera = db.query(User).filter(User.employee_id == "EMP-002").one()
            bal = db.query(LeaveBalance).filter(LeaveBalance.employee_id == meera.id).one()
            assert bal.used_days == 3
            assert bal.reserved_pending_days == 0

    app.dependency_overrides.clear()
    engine.dispose()
