from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.exceptions import UnauthorizedException
from app.core.logging import get_logger
from app.core.security import create_access_token, verify_password
from app.repositories.user_repository import UserRepository
from app.schemas.auth import LoginRequest, LoginResponse, UserProfile

logger = get_logger("app.services.auth")


class AuthService:
    """Handles credential verification and JWT issuance."""

    def __init__(self, db: Session, settings: Settings) -> None:
        self.db = db
        self.settings = settings
        self.users = UserRepository(db)

    def login(self, payload: LoginRequest) -> LoginResponse:
        user = self.users.get_by_email(payload.email)
        if user is None or not verify_password(payload.password, user.password_hash):
            logger.warning(
                "Authentication failed",
                extra={"extra_fields": {"email": payload.email}},
            )
            raise UnauthorizedException(
                message="Invalid email or password",
                code="INVALID_CREDENTIALS",
            )

        if not user.is_active:
            logger.warning(
                "Inactive account login attempt",
                extra={"extra_fields": {"user_id": user.id}},
            )
            raise UnauthorizedException(
                message="User account is inactive",
                code="INACTIVE_ACCOUNT",
            )

        token, expires_in = create_access_token(
            subject=user.id,
            role=user.role,
            employee_id=user.employee_id,
            settings=self.settings,
        )
        logger.info(
            "User authenticated",
            extra={"extra_fields": {"user_id": user.id, "role": user.role}},
        )

        return LoginResponse(
            access_token=token,
            expires_in=expires_in,
            user=UserProfile.model_validate(user),
        )
