from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import ForbiddenException
from app.core.security import create_access_token, hash_password
from app.db.seed import DEMO_PASSWORD, seed_demo_data
from app.models import User, UserRole
from app.services.authorization_service import AuthorizationService


def _login(client: TestClient, email: str, password: str = DEMO_PASSWORD) -> str:
    response = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200
    return response.json()["access_token"]


def test_login_and_me_flow(client: TestClient, db_session: Session) -> None:
    seed_demo_data(db_session)

    response = client.post(
        "/api/v1/auth/login",
        json={"email": "AARAV.SHARMA@policyflow.demo", "password": DEMO_PASSWORD},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["expires_in"] > 0
    assert body["user"]["employee_id"] == "EMP-001"
    assert body["user"]["role"] == "EMPLOYEE"
    assert body["user"]["leave_balance"]["available_days"] == 15

    me_response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {body['access_token']}"},
    )
    assert me_response.status_code == 200
    assert me_response.json()["email"] == "aarav.sharma@policyflow.demo"


def test_login_rejects_invalid_credentials_and_inactive_users(
    client: TestClient,
    db_session: Session,
) -> None:
    seed_demo_data(db_session)

    wrong_password = client.post(
        "/api/v1/auth/login",
        json={"email": "aarav.sharma@policyflow.demo", "password": "WrongPassword!"},
    )
    assert wrong_password.status_code == 401
    assert wrong_password.json()["error"]["code"] == "INVALID_CREDENTIALS"

    unknown_user = client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@policyflow.demo", "password": DEMO_PASSWORD},
    )
    assert unknown_user.status_code == 401

    aarav = db_session.query(User).filter(User.employee_id == "EMP-001").one()
    aarav.is_active = False
    db_session.commit()

    inactive_login = client.post(
        "/api/v1/auth/login",
        json={"email": "aarav.sharma@policyflow.demo", "password": DEMO_PASSWORD},
    )
    assert inactive_login.status_code == 401
    assert inactive_login.json()["error"]["code"] == "INACTIVE_ACCOUNT"


def test_protected_endpoints_require_valid_non_expired_jwt(
    client: TestClient,
    db_session: Session,
) -> None:
    seed_demo_data(db_session)
    aarav = db_session.query(User).filter(User.employee_id == "EMP-001").one()

    missing = client.get("/api/v1/auth/me")
    assert missing.status_code == 401
    assert missing.json()["error"]["code"] == "MISSING_TOKEN"

    malformed = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer not-a-jwt"})
    assert malformed.status_code == 401
    assert malformed.json()["error"]["code"] == "INVALID_TOKEN"

    expired_token, _ = create_access_token(
        subject=aarav.id,
        role=aarav.role,
        employee_id=aarav.employee_id,
        settings=get_settings(),
        expires_delta=timedelta(seconds=-10),
    )
    expired = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert expired.status_code == 401
    assert expired.json()["error"]["code"] == "TOKEN_EXPIRED"


def test_employee_rbac_blocks_manager_routes_and_other_employee_records(
    client: TestClient,
    db_session: Session,
) -> None:
    seed_demo_data(db_session)
    aarav = db_session.query(User).filter(User.employee_id == "EMP-001").one()
    meera = db_session.query(User).filter(User.employee_id == "EMP-002").one()

    token = _login(client, aarav.email)
    headers = {"Authorization": f"Bearer {token}"}

    # Employee cannot access manager-only team endpoint
    team_res = client.get("/api/v1/users/team", headers=headers)
    assert team_res.status_code == 403
    assert team_res.json()["error"]["code"] == "INSUFFICIENT_ROLE"

    # Employee can access their own profile
    self_res = client.get(f"/api/v1/users/{aarav.id}", headers=headers)
    assert self_res.status_code == 200
    assert self_res.json()["employee_id"] == "EMP-001"

    # Employee cannot access another employee's profile
    other_res = client.get(f"/api/v1/users/{meera.id}", headers=headers)
    assert other_res.status_code == 403
    assert other_res.json()["error"]["code"] == "FORBIDDEN_EMPLOYEE_ACCESS"


def test_manager_rbac_scoped_to_assigned_employees_only(
    client: TestClient,
    db_session: Session,
) -> None:
    seed_demo_data(db_session)
    priya = db_session.query(User).filter(User.employee_id == "MGR-001").one()
    aarav = db_session.query(User).filter(User.employee_id == "EMP-001").one()

    # Create a second manager and an employee assigned to that second manager
    other_manager = User(
        employee_id="MGR-002",
        full_name="Vikram Rao",
        email="vikram.rao@policyflow.demo",
        password_hash=hash_password(DEMO_PASSWORD),
        role=UserRole.MANAGER.value,
        department="Operations",
        designation="Operations Manager",
    )
    db_session.add(other_manager)
    db_session.flush()

    unassigned_emp = User(
        employee_id="EMP-004",
        full_name="Kiran Joshi",
        email="kiran.joshi@policyflow.demo",
        password_hash=hash_password(DEMO_PASSWORD),
        role=UserRole.EMPLOYEE.value,
        department="Operations",
        designation="Ops Analyst",
        manager_id=other_manager.id,
    )
    db_session.add(unassigned_emp)
    db_session.commit()

    token = _login(client, priya.email)
    headers = {"Authorization": f"Bearer {token}"}

    # Manager's /team list includes only her 3 assigned employees, excluding EMP-004
    team_res = client.get("/api/v1/users/team", headers=headers)
    assert team_res.status_code == 200
    returned_ids = {member["employee_id"] for member in team_res.json()}
    assert returned_ids == {"EMP-001", "EMP-002", "EMP-003"}

    # Manager can view assigned employee
    assigned_res = client.get(f"/api/v1/users/{aarav.id}", headers=headers)
    assert assigned_res.status_code == 200

    # Manager cannot view unassigned employee
    unassigned_res = client.get(f"/api/v1/users/{unassigned_emp.id}", headers=headers)
    assert unassigned_res.status_code == 403
    assert unassigned_res.json()["error"]["code"] == "FORBIDDEN_EMPLOYEE_ACCESS"


def test_authorization_service_record_and_review_guards(db_session: Session) -> None:
    seed_demo_data(db_session)
    priya = db_session.query(User).filter(User.employee_id == "MGR-001").one()
    aarav = db_session.query(User).filter(User.employee_id == "EMP-001").one()
    meera = db_session.query(User).filter(User.employee_id == "EMP-002").one()

    AuthorizationService.assert_can_access_employee_record(aarav, aarav.id, aarav.manager_id)
    AuthorizationService.assert_can_access_employee_record(priya, aarav.id, aarav.manager_id)
    AuthorizationService.assert_manager_can_review(priya, aarav.manager_id)

    with pytest.raises(ForbiddenException):
        AuthorizationService.assert_can_access_employee_record(aarav, meera.id, meera.manager_id)

    with pytest.raises(ForbiddenException):
        AuthorizationService.assert_manager_can_review(aarav, aarav.manager_id)

    with pytest.raises(ForbiddenException):
        AuthorizationService.assert_manager_can_review(priya, "some-other-manager-id")
