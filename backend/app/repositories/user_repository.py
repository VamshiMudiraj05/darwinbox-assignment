from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.models.user import User
from app.repositories.base import BaseRepository


class UserRepository(BaseRepository[User]):
    """Data-access operations for user accounts and manager-employee hierarchies."""

    def __init__(self, db: Session) -> None:
        super().__init__(User, db)

    def get_by_id_with_balance(self, user_id: str) -> User | None:
        stmt = (
            select(User)
            .options(joinedload(User.leave_balance))
            .where(User.id == user_id)
        )
        return self.db.scalar(stmt)

    def get_by_email(self, email: str) -> User | None:
        normalized = email.strip().lower()
        stmt = (
            select(User)
            .options(joinedload(User.leave_balance))
            .where(func.lower(User.email) == normalized)
        )
        return self.db.scalar(stmt)

    def get_by_employee_id(self, employee_id: str) -> User | None:
        stmt = (
            select(User)
            .options(joinedload(User.leave_balance))
            .where(User.employee_id == employee_id.strip())
        )
        return self.db.scalar(stmt)

    def list_direct_reports(self, manager_id: str) -> list[User]:
        stmt = (
            select(User)
            .options(joinedload(User.leave_balance))
            .where(User.manager_id == manager_id, User.is_active.is_(True))
            .order_by(User.employee_id.asc())
        )
        return list(self.db.scalars(stmt).all())
