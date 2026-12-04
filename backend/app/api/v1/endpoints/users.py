from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.dependencies.auth import get_current_user, require_manager
from app.core.database import get_db
from app.core.exceptions import NotFoundException
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.schemas.auth import UserProfile
from app.services.authorization_service import AuthorizationService

router = APIRouter(prefix="/users", tags=["Users & RBAC"])


@router.get(
    "/team",
    response_model=list[UserProfile],
    summary="List employees assigned to the authenticated manager",
)
def list_assigned_team(
    manager: User = Depends(require_manager),
    db: Session = Depends(get_db),
) -> list[UserProfile]:
    """Return only active employees directly assigned to the authenticated manager."""
    reports = UserRepository(db).list_direct_reports(manager.id)
    return [UserProfile.model_validate(emp) for emp in reports]


@router.get(
    "/{user_id}",
    response_model=UserProfile,
    summary="Get user profile with RBAC scoping",
)
def get_user_profile(
    user_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserProfile:
    """Allow an employee to read their own profile or a manager to read assigned employees."""
    target = UserRepository(db).get_by_id_with_balance(user_id)
    if target is None:
        raise NotFoundException(message="User not found", code="USER_NOT_FOUND")

    AuthorizationService.assert_can_view_employee_profile(actor=current_user, target=target)
    return UserProfile.model_validate(target)
