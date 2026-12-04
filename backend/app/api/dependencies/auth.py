from collections.abc import Callable

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.core.exceptions import ForbiddenException, UnauthorizedException
from app.core.security import decode_access_token
from app.models.enums import UserRole
from app.models.user import User
from app.repositories.user_repository import UserRepository

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> User:
    """Validate Bearer JWT and return the active authenticated user."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise UnauthorizedException(
            message="Authentication credentials were not provided",
            code="MISSING_TOKEN",
        )

    try:
        payload = decode_access_token(credentials.credentials, settings=settings)
    except jwt.ExpiredSignatureError as exc:
        raise UnauthorizedException(
            message="Authentication token has expired",
            code="TOKEN_EXPIRED",
        ) from exc
    except jwt.PyJWTError as exc:
        raise UnauthorizedException(
            message="Invalid authentication token",
            code="INVALID_TOKEN",
        ) from exc

    user_id = payload.get("sub")
    if not isinstance(user_id, str) or not user_id:
        raise UnauthorizedException(
            message="Invalid authentication token subject",
            code="INVALID_TOKEN",
        )

    user = UserRepository(db).get_by_id_with_balance(user_id)
    if user is None or not user.is_active:
        raise UnauthorizedException(
            message="Authenticated user account is unavailable or inactive",
            code="USER_INACTIVE_OR_MISSING",
        )

    return user


def require_roles(*allowed_roles: UserRole) -> Callable[[User], User]:
    """Build a FastAPI dependency that enforces role-based access control."""
    allowed_values = {role.value for role in allowed_roles}

    def _role_guard(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_values:
            raise ForbiddenException(
                message="You do not have the required role to perform this action",
                code="INSUFFICIENT_ROLE",
            )
        return current_user

    return _role_guard


require_employee = require_roles(UserRole.EMPLOYEE)
require_manager = require_roles(UserRole.MANAGER)
require_authenticated = require_roles(UserRole.EMPLOYEE, UserRole.MANAGER)
