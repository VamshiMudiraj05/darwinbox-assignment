from app.core.exceptions import ForbiddenException
from app.models.enums import UserRole
from app.models.user import User


class AuthorizationService:
    """Centralized server-side RBAC and relationship-scoped authorization guards."""

    @staticmethod
    def assert_can_view_employee_profile(actor: User, target: User) -> None:
        """Allow users to view themselves, and managers to view their assigned reports only."""
        if actor.id == target.id:
            return
        if actor.role == UserRole.MANAGER.value and target.manager_id == actor.id:
            return
        raise ForbiddenException(
            message="You do not have permission to access this employee's records",
            code="FORBIDDEN_EMPLOYEE_ACCESS",
        )

    @staticmethod
    def assert_can_access_employee_record(
        actor: User,
        owner_id: str,
        owner_manager_id: str | None,
    ) -> None:
        """Enforce employee self-only access and manager assigned-team access."""
        if actor.id == owner_id:
            return
        if actor.role == UserRole.MANAGER.value and owner_manager_id == actor.id:
            return
        raise ForbiddenException(
            message="You are not authorized to access records outside your scope",
            code="FORBIDDEN_RECORD_ACCESS",
        )

    @staticmethod
    def assert_manager_can_review(manager: User, owner_manager_id: str | None) -> None:
        """Restrict approval/rejection actions to the employee's assigned active manager."""
        if manager.role != UserRole.MANAGER.value:
            raise ForbiddenException(
                message="Manager role is required to review requests",
                code="FORBIDDEN_MANAGER_REQUIRED",
            )
        if owner_manager_id != manager.id:
            raise ForbiddenException(
                message="Managers can only review requests for their assigned employees",
                code="FORBIDDEN_UNASSIGNED_EMPLOYEE",
            )
