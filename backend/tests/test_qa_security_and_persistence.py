import json
import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings, get_settings
from app.core.database import Base, create_db_engine, get_db
from app.core.security import create_access_token, hash_password
from app.db.seed import DEMO_PASSWORD, seed_demo_data
from app.main import create_app
from app.models import (
    AuditRequestType,
    ExpenseClaim,
    ExpenseLineItem,
    LeaveBalance,
    LeaveRequest,
    User,
    UserRole,
)
from app.repositories.audit_repository import AuditRepository
from app.services.expense_extraction_service import (
    ExpenseExtractionService,
    GeminiExpenseExtractor,
)


def _login(client: TestClient, email: str, password: str = DEMO_PASSWORD) -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_auth_token_tampering_expiration_and_direct_rbac_bypass(
    client: TestClient,
    db_session: Session,
    test_settings: Settings,
    caplog: pytest.LogCaptureFixture,
) -> None:
    seed_demo_data(db_session)
    caplog.set_level(logging.INFO)

    aarav = db_session.query(User).filter(User.employee_id == "EMP-001").one()
    priya = db_session.query(User).filter(User.employee_id == "MGR-001").one()

    # Unassigned second manager & employee
    other_mgr = User(
        employee_id="MGR-QA1",
        full_name="QA Other Manager",
        email="other.mgr.qa@policyflow.demo",
        password_hash=hash_password(DEMO_PASSWORD),
        role=UserRole.MANAGER.value,
        department="Sales",
        designation="Sales Manager",
        manager_id=None,
        is_active=True,
    )
    db_session.add(other_mgr)
    db_session.commit()

    # 1. Missing JWT
    assert client.get("/api/v1/auth/me").status_code == 401
    assert client.get("/api/v1/leaves/balance").status_code == 401

    # 2. Expired JWT
    expired_token, _ = create_access_token(
        subject=aarav.id,
        role=aarav.role,
        employee_id=aarav.employee_id,
        settings=test_settings,
        expires_delta=timedelta(seconds=-10),
    )
    expired_res = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert expired_res.status_code == 401
    assert expired_res.json()["error"]["code"] == "TOKEN_EXPIRED"

    # 3. Wrong-secret forged JWT
    forged_settings = Settings(
        database_url="sqlite:///:memory:",
        environment="test",
        jwt_secret_key="forged-wrong-secret-key-not-matching-server",
    )
    forged_token, _ = create_access_token(
        subject=priya.id,
        role=UserRole.MANAGER.value,
        employee_id=priya.employee_id,
        settings=forged_settings,
    )
    forged_res = client.get(
        "/api/v1/users/team",
        headers={"Authorization": f"Bearer {forged_token}"},
    )
    assert forged_res.status_code == 401
    assert forged_res.json()["error"]["code"] == "INVALID_TOKEN"

    # 4. Login & verify logs never leak password, secret key, or JWT token
    emp_headers = _login(client, aarav.email)
    meera_headers = _login(client, "meera.krishnan@policyflow.demo")
    other_mgr_headers = _login(client, other_mgr.email)

    joined_logs = "\n".join(rec.getMessage() for rec in caplog.records)
    assert DEMO_PASSWORD not in joined_logs
    assert test_settings.jwt_secret_key not in joined_logs
    assert emp_headers["Authorization"].split(" ")[1] not in joined_logs

    # 5. Employee attempting manager endpoints directly
    leave_res = client.post(
        "/api/v1/leaves",
        headers=emp_headers,
        json={
            "start_date": "2027-04-05",
            "end_date": "2027-04-05",
            "leave_type": "CASUAL",
            "reason": "Direct RBAC test leave",
        },
    )
    assert leave_res.status_code == 201
    leave_id = leave_res.json()["id"]

    exp_res = client.post(
        "/api/v1/expenses",
        headers=emp_headers,
        json={
            "original_description": "Cab for direct RBAC check",
            "items": [{"category": "TRAVEL", "expense_date": "2026-12-03", "amount": "1800.00"}],
        },
    )
    assert exp_res.status_code == 201
    claim_id = exp_res.json()["id"]

    for method, url in (
        ("GET", "/api/v1/leaves/pending"),
        ("GET", "/api/v1/expenses/pending"),
        ("GET", "/api/v1/users/team"),
        ("GET", "/api/v1/audit"),
        ("POST", f"/api/v1/leaves/{leave_id}/approve"),
        ("POST", f"/api/v1/leaves/{leave_id}/reject"),
        ("POST", f"/api/v1/expenses/{claim_id}/approve"),
        ("POST", f"/api/v1/expenses/{claim_id}/reject"),
    ):
        res = client.request(method, url, headers=emp_headers, json={"manager_remarks": "Bypass"})
        assert res.status_code == 403, f"Expected 403 for {method} {url}, got {res.status_code}"

    # 6. Cross-employee and unassigned-manager isolation
    assert client.get(f"/api/v1/leaves/{leave_id}", headers=meera_headers).status_code == 403
    assert client.get(f"/api/v1/expenses/{claim_id}", headers=meera_headers).status_code == 403
    assert client.get(f"/api/v1/users/{aarav.id}", headers=meera_headers).status_code == 403
    assert client.get(f"/api/v1/users/{aarav.id}", headers=other_mgr_headers).status_code == 403
    assert (
        client.post(
            f"/api/v1/expenses/{claim_id}/approve",
            headers=other_mgr_headers,
            json={"manager_remarks": "Cross-team approve"},
        ).status_code
        == 403
    )


def test_cors_headers_only_allow_configured_origins(client: TestClient) -> None:
    allowed = client.options(
        "/api/v1/health",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert allowed.status_code == 200
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:5173"

    blocked = client.options(
        "/api/v1/health",
        headers={
            "Origin": "https://attacker.example",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert blocked.headers.get("access-control-allow-origin") is None


def test_decimal_precision_boundaries_and_split_claim_enforcement(
    client: TestClient,
    db_session: Session,
) -> None:
    seed_demo_data(db_session)
    headers = _login(client, "aarav.sharma@policyflow.demo")

    # Fractional-paise rounding bypass must be blocked (>2 decimals and sub-paisa 0.001)
    for bad_amount in ("0.001", "0.00", "-50.00", "1500.004", "800.004"):
        res = client.post(
            "/api/v1/expenses",
            headers=headers,
            json={
                "original_description": "Invalid precision attempt",
                "items": [{"category": "FOOD", "expense_date": "2026-12-01", "amount": bad_amount}],
            },
        )
        assert res.status_code == 422, (
            f"Expected 422 for amount={bad_amount}, got {res.status_code}"
        )

    # Split-claim exact boundary: 799.99 + 0.01 = 800.00 (passes), +0.01 = 800.01 (blocked)
    first = client.post(
        "/api/v1/expenses",
        headers=headers,
        json={
            "original_description": "Lunch 799.99",
            "items": [{"category": "FOOD", "expense_date": "2026-12-01", "amount": "799.99"}],
        },
    )
    assert first.status_code == 201
    assert first.json()["status"] == "APPROVED"

    second = client.post(
        "/api/v1/expenses",
        headers=headers,
        json={
            "original_description": "Coffee 0.01",
            "items": [{"category": "FOOD", "expense_date": "2026-12-01", "amount": "0.01"}],
        },
    )
    assert second.status_code == 201
    assert second.json()["status"] == "APPROVED"

    third = client.post(
        "/api/v1/expenses",
        headers=headers,
        json={
            "original_description": "Extra 0.01 exceeds 800.00 cap",
            "items": [{"category": "FOOD", "expense_date": "2026-12-01", "amount": "0.01"}],
        },
    )
    assert third.status_code == 422
    assert third.json()["error"]["code"] == "DAILY_LIMIT_EXCEEDED"

    # Approval threshold boundary: 1500.00 (AUTO) vs 1500.01 (MANAGER_REVIEW) vs 2500.01 (BLOCKED)
    auto_1500 = client.post(
        "/api/v1/expenses",
        headers=headers,
        json={
            "original_description": "Travel 1500.00",
            "items": [{"category": "TRAVEL", "expense_date": "2026-12-02", "amount": "1500.00"}],
        },
    )
    assert auto_1500.status_code == 201
    assert auto_1500.json()["status"] == "APPROVED"
    assert auto_1500.json()["approval_method"] == "AUTO"

    mgr_1500_01 = client.post(
        "/api/v1/expenses",
        headers=headers,
        json={
            "original_description": "Travel 1500.01",
            "items": [{"category": "TRAVEL", "expense_date": "2026-12-03", "amount": "1500.01"}],
        },
    )
    assert mgr_1500_01.status_code == 201
    assert mgr_1500_01.json()["status"] == "PENDING"
    assert mgr_1500_01.json()["approval_method"] == "PENDING"

    blocked_2500_01 = client.post(
        "/api/v1/expenses",
        headers=headers,
        json={
            "original_description": "Travel 2500.01",
            "items": [{"category": "TRAVEL", "expense_date": "2026-12-04", "amount": "2500.01"}],
        },
    )
    assert blocked_2500_01.status_code == 422
    assert blocked_2500_01.json()["error"]["code"] == "DAILY_LIMIT_EXCEEDED"


def test_input_length_limits_sqli_and_untrusted_ai_outputs(
    client: TestClient,
    db_session: Session,
) -> None:
    seed_demo_data(db_session)
    headers = _login(client, "aarav.sharma@policyflow.demo")

    # Over-length payloads rejected with 422
    too_long_desc = "cab " * 600  # 2400 chars > 2000 limit
    assert (
        client.post(
            "/api/v1/expenses/extract",
            headers=headers,
            json={"description": too_long_desc},
        ).status_code
        == 422
    )

    too_long_reason = "x" * 1001
    assert (
        client.post(
            "/api/v1/leaves",
            headers=headers,
            json={
                "start_date": "2027-05-03",
                "end_date": "2027-05-03",
                "leave_type": "CASUAL",
                "reason": too_long_reason,
            },
        ).status_code
        == 422
    )

    # SQL injection + XSS payloads are treated strictly as literal data
    sqli_xss_text = "Lunch '; DROP TABLE users; -- <script>alert('xss')</script> today"
    res = client.post(
        "/api/v1/leaves",
        headers=headers,
        json={
            "start_date": "2027-05-04",
            "end_date": "2027-05-04",
            "leave_type": "CASUAL",
            "reason": sqli_xss_text,
        },
    )
    assert res.status_code == 201
    assert res.json()["reason"] == sqli_xss_text
    assert db_session.query(User).count() == 4

    # Untrusted Gemini output with >2 decimals (e.g., 1500.004) or extra forbidden field
    bad_payload = {
        "candidates": [
            {
                "content": {
                    "parts": [
                        {
                            "text": json.dumps(
                                {
                                    "items": [
                                        {
                                            "category": "TRAVEL",
                                            "expense_date": "2026-12-03",
                                            "amount": "1500.004",
                                        }
                                    ],
                                    "warnings": [],
                                    "clarification_required": False,
                                }
                            )
                        }
                    ]
                }
            }
        ]
    }
    mock_transport = httpx.MockTransport(lambda _req: httpx.Response(200, json=bad_payload))
    settings = Settings(gemini_api_key="dummy-test-key", environment="test")
    extractor = GeminiExpenseExtractor(
        settings=settings,
        http_client=httpx.Client(transport=mock_transport),
    )
    service = ExpenseExtractionService(settings=settings, ai_provider=extractor)
    outcome = service.extract("Cab on 2026-12-03 for Rs 1500.004", reference_date=date(2026, 12, 4))
    assert outcome.extractor_used == "rejected_untrusted_ai"
    assert outcome.result.clarification_required is True
    assert outcome.result.items == []

    # Deprecated 404 model name automatically retries supported fallback models
    def mock_404_then_ok(request: httpx.Request) -> httpx.Response:
        if "gemini-2.5-flash:" in str(request.url):
            return httpx.Response(404, json={"error": {"code": 404}})
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {
                                    "text": json.dumps(
                                        {
                                            "items": [
                                                {
                                                    "category": "TRAVEL",
                                                    "expense_date": "2026-12-04",
                                                    "amount": "400.00",
                                                }
                                            ],
                                            "warnings": [],
                                            "clarification_required": False,
                                        }
                                    )
                                }
                            ]
                        }
                    }
                ]
            },
        )

    fallback_settings = Settings(
        gemini_api_key="dummy-test-key",
        gemini_model="gemini-2.5-flash",
        environment="test",
    )
    fallback_extractor = GeminiExpenseExtractor(
        settings=fallback_settings,
        http_client=httpx.Client(transport=httpx.MockTransport(mock_404_then_ok)),
    )
    fallback_outcome = ExpenseExtractionService(
        settings=fallback_settings,
        ai_provider=fallback_extractor,
    ).extract("Spent Rs 400 on cab today.", reference_date=date(2026, 12, 4))
    assert fallback_outcome.extractor_used == "gemini"
    assert len(fallback_outcome.result.items) == 1
    assert str(fallback_outcome.result.items[0].amount) == "400.00"


def test_atomic_transaction_rollback_on_failure(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    seed_demo_data(db_session)
    emp_headers = _login(client, "meera.krishnan@policyflow.demo")
    mgr_headers = _login(client, "priya.nair@policyflow.demo")

    meera = db_session.query(User).filter(User.employee_id == "EMP-002").one()
    initial_bal = db_session.query(LeaveBalance).filter(LeaveBalance.employee_id == meera.id).one()
    assert initial_bal.reserved_pending_days == 0
    assert initial_bal.used_days == 0

    # Create one legitimate leave BEFORE breaking audit writes, to also test approve rollback
    valid_leave = client.post(
        "/api/v1/leaves",
        headers=emp_headers,
        json={
            "start_date": "2027-06-07",
            "end_date": "2027-06-08",
            "leave_type": "ANNUAL",
            "reason": "Pre-rollback valid request",
        },
    )
    assert valid_leave.status_code == 201
    valid_leave_id = valid_leave.json()["id"]
    before_leave_ids = {
        row.id
        for row in db_session.query(LeaveRequest).filter(LeaveRequest.employee_id == meera.id).all()
    }
    before_expense_count = (
        db_session.query(ExpenseClaim).filter(ExpenseClaim.employee_id == meera.id).count()
    )
    before_line_item_count = db_session.query(ExpenseLineItem).count()

    # Simulate database failure inside AuditRepository.create_log
    def fail_audit(*args, **kwargs):  # type: ignore[no-untyped-def]
        raise RuntimeError("Simulated mid-transaction audit failure")

    monkeypatch.setattr(AuditRepository, "create_log", fail_audit)

    # 1. Leave submission failure must roll back BOTH LeaveRequest insert and balance reservation
    with TestClient(client.app, raise_server_exceptions=False) as non_raising_client:  # type: ignore[arg-type]
        fail_leave_res = non_raising_client.post(
            "/api/v1/leaves",
            headers=emp_headers,
            json={
                "start_date": "2027-06-14",
                "end_date": "2027-06-16",
                "leave_type": "CASUAL",
                "reason": "Should roll back cleanly",
            },
        )
        assert fail_leave_res.status_code == 500

        # 2. Leave approval failure must keep leave PENDING and reserved=2, used=0
        fail_approve_res = non_raising_client.post(
            f"/api/v1/leaves/{valid_leave_id}/approve",
            headers=mgr_headers,
            json={"manager_remarks": "Should rollback"},
        )
        assert fail_approve_res.status_code == 500

        # 3. Expense submission failure must roll back BOTH claim and line items
        fail_exp_res = non_raising_client.post(
            "/api/v1/expenses",
            headers=emp_headers,
            json={
                "original_description": "Should rollback claim",
                "items": [{"category": "FOOD", "expense_date": "2026-12-03", "amount": "450.00"}],
            },
        )
        assert fail_exp_res.status_code == 500

    db_session.expire_all()
    leaves_after = db_session.query(LeaveRequest).filter(LeaveRequest.employee_id == meera.id).all()
    assert {row.id for row in leaves_after} == before_leave_ids
    valid_leave_row = next(row for row in leaves_after if row.id == valid_leave_id)
    assert valid_leave_row.status == "PENDING"

    bal_after = db_session.query(LeaveBalance).filter(LeaveBalance.employee_id == meera.id).one()
    assert bal_after.reserved_pending_days == 2
    assert bal_after.used_days == 0

    assert (
        db_session.query(ExpenseClaim).filter(ExpenseClaim.employee_id == meera.id).count()
        == before_expense_count
    )
    assert db_session.query(ExpenseLineItem).count() == before_line_item_count


def test_persistence_across_backend_restart_and_concurrent_expense_decisions(
    tmp_path: Path,
) -> None:
    db_file = tmp_path / "restart_and_concurrency.db"
    settings = Settings(database_url=f"sqlite:///{db_file.as_posix()}", environment="test")

    # Boot #1: seed and submit leave + pending expense + auto-approved expense
    engine_one = create_db_engine(settings)
    Base.metadata.create_all(bind=engine_one)
    SessionOne = sessionmaker(
        bind=engine_one,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
    )
    with SessionOne() as db:
        seed_demo_data(db)

    app_one = create_app()

    def override_db_one():
        s = SessionOne()
        try:
            yield s
        finally:
            s.close()

    app_one.dependency_overrides[get_db] = override_db_one
    app_one.dependency_overrides[get_settings] = lambda: settings

    with TestClient(app_one) as client_one:
        emp_headers = _login(client_one, "aarav.sharma@policyflow.demo")
        leave_res = client_one.post(
            "/api/v1/leaves",
            headers=emp_headers,
            json={
                "start_date": "2027-07-05",
                "end_date": "2027-07-06",
                "leave_type": "ANNUAL",
                "reason": "Persists across restart",
            },
        )
        assert leave_res.status_code == 201
        leave_id = leave_res.json()["id"]

        exp_res = client_one.post(
            "/api/v1/expenses",
            headers=emp_headers,
            json={
                "original_description": "Client airport transfer",
                "items": [
                    {"category": "TRAVEL", "expense_date": "2026-12-03", "amount": "2100.00"}
                ],
            },
        )
        assert exp_res.status_code == 201
        claim_id = exp_res.json()["id"]

    engine_one.dispose()

    # Boot #2: brand new engine, sessionmaker, and FastAPI app pointing to same file
    engine_two = create_db_engine(settings)
    SessionTwo = sessionmaker(
        bind=engine_two,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
    )
    app_two = create_app()

    def override_db_two():
        s = SessionTwo()
        try:
            yield s
        finally:
            s.close()

    app_two.dependency_overrides[get_db] = override_db_two
    app_two.dependency_overrides[get_settings] = lambda: settings

    try:
        with TestClient(app_two) as client_two:
            emp_headers_two = _login(client_two, "aarav.sharma@policyflow.demo")
            mgr_headers_two = _login(client_two, "priya.nair@policyflow.demo")

            # Verify leave, reserved balance (2 seeded + 2 new), and expense survived restart
            bal = client_two.get("/api/v1/leaves/balance", headers=emp_headers_two).json()
            assert bal["reserved_pending_days"] == 4
            leave_check = client_two.get(f"/api/v1/leaves/{leave_id}", headers=emp_headers_two)
            assert leave_check.status_code == 200
            claim_detail = client_two.get(f"/api/v1/expenses/{claim_id}", headers=mgr_headers_two)
            assert claim_detail.status_code == 200
            assert claim_detail.json()["total_amount_paise"] == 210000

            # Concurrent manager approve vs reject on the persisted pending expense claim
            def decide(action: str) -> int:
                with TestClient(app_two) as thread_client:
                    res = thread_client.post(
                        f"/api/v1/expenses/{claim_id}/{action}",
                        headers=mgr_headers_two,
                        json={"manager_remarks": f"Concurrent {action}"},
                    )
                    return res.status_code

            with ThreadPoolExecutor(max_workers=2) as pool:
                statuses = list(pool.map(decide, ["approve", "reject"]))

            assert sorted(statuses) == [200, 409]

            with SessionTwo() as verify_db:
                logs = AuditRepository(verify_db).list_for_request(
                    AuditRequestType.EXPENSE,
                    claim_id,
                )
                assert len(logs) == 2  # SUBMITTED + exactly 1 concurrent manager decision
    finally:
        engine_two.dispose()
