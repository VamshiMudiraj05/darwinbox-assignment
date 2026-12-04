from datetime import UTC, datetime

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.exceptions import (
    ConflictException,
    NotFoundException,
    PolicyViolationException,
)
from app.core.logging import get_logger
from app.models.enums import (
    ApprovalMethod,
    AuditActorType,
    AuditRequestType,
    ExpenseCategory,
    RequestStatus,
)
from app.models.expense_claim import ExpenseClaim
from app.models.expense_line_item import ExpenseLineItem
from app.models.user import User
from app.policies.expense_policy import (
    ExpensePolicyEngine,
    ExpensePolicyInput,
    ExpensePolicyItemInput,
)
from app.repositories.audit_repository import AuditRepository
from app.repositories.expense_repository import ExpenseRepository
from app.repositories.user_repository import UserRepository
from app.schemas.expense import (
    ExpenseClaimDetailResponse,
    ExpenseClaimResponse,
    ExpenseExtractResponse,
    ExpenseLineItemResponse,
    ExpenseSubmitRequest,
    ExtractedLineItemPreview,
)
from app.schemas.leave import AuditLogResponse, LeaveEmployeeSummary
from app.services.authorization_service import AuthorizationService
from app.services.expense_extraction_service import ExpenseExtractionService
from app.utils.money import format_inr, paise_to_rupees, rupees_to_paise

logger = get_logger("app.services.expense")


class ExpenseService:
    """Orchestrates untrusted extraction previews, deterministic policy enforcement, and audits."""

    def __init__(
        self,
        db: Session,
        settings: Settings | None = None,
        extraction_service: ExpenseExtractionService | None = None,
    ) -> None:
        self.db = db
        self.settings = settings or get_settings()
        self.expenses = ExpenseRepository(db)
        self.audits = AuditRepository(db)
        self.users = UserRepository(db)
        self.policy = ExpensePolicyEngine()
        self.extraction_service = extraction_service or ExpenseExtractionService(
            settings=self.settings
        )

    def _begin_write_transaction(self) -> None:
        """Acquire a concurrency-safe write lock before reading mutable expense totals on SQLite."""
        if self.db.bind is not None and self.db.bind.dialect.name == "sqlite":
            if (
                self.db.in_transaction()
                and not self.db.new
                and not self.db.dirty
                and not self.db.deleted
            ):
                self.db.commit()
            if not self.db.in_transaction():
                self.db.execute(text("BEGIN IMMEDIATE"))

    @staticmethod
    def _serialize_claim(claim: ExpenseClaim) -> ExpenseClaimResponse:
        items = [
            ExpenseLineItemResponse(
                id=item.id,
                category=item.category,
                expense_date=item.expense_date,
                amount_paise=item.amount_paise,
                amount_inr=format_inr(item.amount_paise),
                description=item.description,
            )
            for item in sorted(claim.line_items, key=lambda i: (i.expense_date, i.category, i.id))
        ]
        employee_summary = (
            LeaveEmployeeSummary.model_validate(claim.employee) if claim.employee else None
        )
        return ExpenseClaimResponse(
            id=claim.id,
            employee_id=claim.employee_id,
            employee=employee_summary,
            original_description=claim.original_description,
            total_amount_paise=claim.total_amount_paise,
            total_amount_inr=format_inr(claim.total_amount_paise),
            currency=claim.currency,
            status=claim.status,
            policy_validation_result=claim.policy_validation_result,
            approval_method=claim.approval_method,
            manager_remarks=claim.manager_remarks,
            reviewed_by=claim.reviewed_by,
            submitted_at=claim.submitted_at,
            reviewed_at=claim.reviewed_at,
            line_items=items,
        )

    def extract_preview(
        self,
        current_user: User,
        description: str,
    ) -> ExpenseExtractResponse:
        """Extract structured items from plain English and pre-check deterministic policies."""
        outcome = self.extraction_service.extract(description=description)
        extracted = outcome.result

        if extracted.clarification_required or not extracted.items:
            return ExpenseExtractResponse(
                items=[],
                warnings=extracted.warnings,
                clarification_required=True,
                extractor_used=outcome.extractor_used,
                total_amount_paise=0,
                total_amount_inr=format_inr(0),
                policy_preview_valid=False,
                policy_preview_message=(
                    extracted.warnings[0]
                    if extracted.warnings
                    else "Clarification required before submission."
                ),
                expected_approval_path=None,
            )

        previews: list[ExtractedLineItemPreview] = []
        policy_items: list[ExpensePolicyItemInput] = []
        category_dates: set[tuple[ExpenseCategory, object]] = set()
        total_paise = 0

        for item in extracted.items:
            paise = rupees_to_paise(item.amount)
            total_paise += paise
            previews.append(
                ExtractedLineItemPreview(
                    category=item.category,
                    expense_date=item.expense_date,
                    amount_inr=f"{paise_to_rupees(paise):.2f}",
                    amount_paise=paise,
                )
            )
            policy_items.append(
                ExpensePolicyItemInput(
                    category=item.category,
                    expense_date=item.expense_date,
                    amount_paise=paise,
                )
            )
            category_dates.add((item.category, item.expense_date))

        existing_totals = self.expenses.get_daily_totals_for_employee(
            current_user.id,
            category_dates,  # type: ignore[arg-type]
        )
        decision = self.policy.evaluate(
            ExpensePolicyInput(
                items=policy_items,
                existing_daily_totals_paise=existing_totals,
            )
        )

        expected_path = None
        if decision.allowed:
            expected_path = "AUTO" if decision.auto_approved else "MANAGER"

        return ExpenseExtractResponse(
            items=previews,
            warnings=extracted.warnings,
            clarification_required=False,
            extractor_used=outcome.extractor_used,
            total_amount_paise=total_paise,
            total_amount_inr=format_inr(total_paise),
            policy_preview_valid=decision.allowed,
            policy_preview_message=decision.reason,
            expected_approval_path=expected_path,
        )

    def submit_claim(
        self,
        current_user: User,
        payload: ExpenseSubmitRequest,
    ) -> ExpenseClaimResponse:
        """Independently validate confirmed line items, enforce policies, persist, and audit."""
        try:
            self._begin_write_transaction()
            self.expenses.lock_employee_row(current_user.id)

            policy_items: list[ExpensePolicyItemInput] = []
            line_item_records: list[ExpenseLineItem] = []
            category_dates: set[tuple[ExpenseCategory, object]] = set()
            total_paise = 0

            for item in payload.items:
                amount_paise = rupees_to_paise(item.amount)
                total_paise += amount_paise
                policy_items.append(
                    ExpensePolicyItemInput(
                        category=item.category,
                        expense_date=item.expense_date,
                        amount_paise=amount_paise,
                    )
                )
                line_item_records.append(
                    ExpenseLineItem(
                        category=item.category.value,
                        expense_date=item.expense_date,
                        amount_paise=amount_paise,
                        description=item.description,
                    )
                )
                category_dates.add((item.category, item.expense_date))

            existing_totals = self.expenses.get_daily_totals_for_employee(
                current_user.id,
                category_dates,  # type: ignore[arg-type]
            )
            decision = self.policy.evaluate(
                ExpensePolicyInput(
                    items=policy_items,
                    existing_daily_totals_paise=existing_totals,
                )
            )

            if not decision.allowed:
                raise PolicyViolationException(message=decision.reason, code=decision.code)

            now = datetime.now(UTC)
            is_auto = decision.auto_approved
            claim_status = RequestStatus.APPROVED if is_auto else RequestStatus.PENDING
            approval_method = ApprovalMethod.AUTO if is_auto else ApprovalMethod.PENDING

            validation_snapshot = {
                "passed": True,
                "code": decision.code,
                "reason": decision.reason,
                **decision.metadata,
            }

            claim = ExpenseClaim(
                employee_id=current_user.id,
                original_description=payload.original_description,
                total_amount_paise=total_paise,
                currency="INR",
                status=claim_status.value,
                policy_validation_result=validation_snapshot,
                approval_method=approval_method.value,
                reviewed_by=None,
                submitted_at=now,
                reviewed_at=now if is_auto else None,
            )
            self.expenses.add(claim)

            for item_model in line_item_records:
                item_model.claim_id = claim.id
                self.db.add(item_model)
            self.db.flush()

            # Always audit initial submission by USER
            self.audits.create_log(
                request_type=AuditRequestType.EXPENSE,
                request_id=claim.id,
                actor_id=current_user.id,
                actor_type=AuditActorType.USER,
                action="SUBMITTED",
                previous_status=None,
                new_status=RequestStatus.PENDING.value,
                reason=f"Expense claim submitted for {format_inr(total_paise)}",
            )

            # Audit automatic approval with SYSTEM actor
            if is_auto:
                self.audits.create_log(
                    request_type=AuditRequestType.EXPENSE,
                    request_id=claim.id,
                    actor_id=None,
                    actor_type=AuditActorType.SYSTEM,
                    action="AUTO_APPROVED",
                    previous_status=RequestStatus.PENDING.value,
                    new_status=RequestStatus.APPROVED.value,
                    reason=decision.reason,
                )

            self.db.commit()
            loaded = self.expenses.get_claim_by_id(claim.id)
            logger.info(
                "Expense claim submitted",
                extra={
                    "extra_fields": {
                        "claim_id": claim.id,
                        "employee_id": current_user.id,
                        "total_amount_paise": total_paise,
                        "status": claim_status.value,
                        "approval_method": approval_method.value,
                    }
                },
            )
            return self._serialize_claim(loaded or claim)
        except Exception:
            self.db.rollback()
            raise

    def list_my_claims(
        self,
        current_user: User,
        status: RequestStatus | None = None,
    ) -> list[ExpenseClaimResponse]:
        claims = self.expenses.list_by_employee(current_user.id, status=status)
        return [self._serialize_claim(claim) for claim in claims]

    def list_pending_for_manager(self, manager: User) -> list[ExpenseClaimResponse]:
        claims = self.expenses.list_for_manager(manager.id, status=RequestStatus.PENDING)
        return [self._serialize_claim(claim) for claim in claims]

    def list_team_claims_for_manager(
        self,
        manager: User,
        status: RequestStatus | None = None,
        employee_id: str | None = None,
    ) -> list[ExpenseClaimResponse]:
        if employee_id is not None:
            target = self.users.get_by_id_with_balance(employee_id)
            if target is None:
                raise NotFoundException(
                    message="Employee not found.",
                    code="USER_NOT_FOUND",
                )
            AuthorizationService.assert_can_view_employee_profile(actor=manager, target=target)

        claims = self.expenses.list_for_manager(
            manager.id,
            status=status,
            employee_id=employee_id,
        )
        return [self._serialize_claim(claim) for claim in claims]

    def get_claim_detail(
        self,
        current_user: User,
        claim_id: str,
    ) -> ExpenseClaimDetailResponse:
        claim = self.expenses.get_claim_by_id(claim_id)
        if claim is None:
            raise NotFoundException(
                message="Expense claim not found.",
                code="EXPENSE_CLAIM_NOT_FOUND",
            )

        AuthorizationService.assert_can_access_employee_record(
            actor=current_user,
            owner_id=claim.employee_id,
            owner_manager_id=claim.employee.manager_id if claim.employee else None,
        )

        logs = self.audits.list_for_request(AuditRequestType.EXPENSE, claim.id)
        audit_responses = [
            AuditLogResponse(
                id=log.id,
                request_type=log.request_type,
                request_id=log.request_id,
                actor_id=log.actor_id,
                actor_type=log.actor_type,
                actor_name=log.actor.full_name if log.actor else "SYSTEM",
                action=log.action,
                previous_status=log.previous_status,
                new_status=log.new_status,
                reason=log.reason,
                created_at=log.created_at,
            )
            for log in logs
        ]

        base = self._serialize_claim(claim).model_dump()
        return ExpenseClaimDetailResponse(**base, audit_logs=audit_responses)

    def approve_claim(
        self,
        manager: User,
        claim_id: str,
        manager_remarks: str | None = None,
    ) -> ExpenseClaimResponse:
        return self._transition_claim(
            manager=manager,
            claim_id=claim_id,
            target_status=RequestStatus.APPROVED,
            action="MANAGER_APPROVED",
            manager_remarks=manager_remarks,
        )

    def reject_claim(
        self,
        manager: User,
        claim_id: str,
        manager_remarks: str | None = None,
    ) -> ExpenseClaimResponse:
        return self._transition_claim(
            manager=manager,
            claim_id=claim_id,
            target_status=RequestStatus.REJECTED,
            action="MANAGER_REJECTED",
            manager_remarks=manager_remarks,
        )

    def _transition_claim(
        self,
        *,
        manager: User,
        claim_id: str,
        target_status: RequestStatus,
        action: str,
        manager_remarks: str | None,
    ) -> ExpenseClaimResponse:
        try:
            self._begin_write_transaction()

            claim = self.expenses.get_claim_by_id(claim_id, for_update=True)
            if claim is None:
                raise NotFoundException(
                    message="Expense claim not found.",
                    code="EXPENSE_CLAIM_NOT_FOUND",
                )

            AuthorizationService.assert_manager_can_review(
                manager=manager,
                owner_manager_id=claim.employee.manager_id if claim.employee else None,
            )

            if claim.status != RequestStatus.PENDING.value:
                raise ConflictException(
                    message=(
                        f"Only pending expense claims can be processed. "
                        f"This claim is already {claim.status}."
                    ),
                    code="EXPENSE_ALREADY_PROCESSED",
                )

            if target_status == RequestStatus.REJECTED and not (manager_remarks or "").strip():
                raise PolicyViolationException(
                    message="A reason is required when rejecting an expense claim.",
                    code="REJECTION_REASON_REQUIRED",
                )

            updated_validation: dict[str, object] | None = None
            if target_status == RequestStatus.APPROVED:
                self.expenses.lock_employee_row(claim.employee_id)
                policy_items = [
                    ExpensePolicyItemInput(
                        category=ExpenseCategory(item.category),
                        expense_date=item.expense_date,
                        amount_paise=item.amount_paise,
                    )
                    for item in claim.line_items
                ]
                category_dates = {(p.category, p.expense_date) for p in policy_items}
                existing_totals = self.expenses.get_daily_totals_for_employee(
                    claim.employee_id,
                    category_dates,
                    exclude_claim_id=claim.id,
                )
                decision = self.policy.evaluate(
                    ExpensePolicyInput(
                        items=policy_items,
                        existing_daily_totals_paise=existing_totals,
                    )
                )
                if not decision.allowed:
                    raise PolicyViolationException(
                        message=(
                            f"Policy revalidation failed; managers cannot override policy limits. "
                            f"{decision.reason}"
                        ),
                        code=decision.code,
                    )
                updated_validation = {
                    "passed": True,
                    "code": decision.code,
                    "reason": decision.reason,
                    "revalidated_on_approval": True,
                    **decision.metadata,
                }

            now = datetime.now(UTC)
            transitioned = self.expenses.atomic_transition_status(
                claim_id=claim.id,
                new_status=target_status,
                approval_method=ApprovalMethod.MANAGER,
                reviewer_id=manager.id,
                manager_remarks=manager_remarks,
                reviewed_at=now,
                policy_validation_result=updated_validation,
            )
            if not transitioned:
                raise ConflictException(
                    message="This expense claim has already been processed by another action.",
                    code="EXPENSE_ALREADY_PROCESSED",
                )

            default_reason = (
                "Expense claim approved by manager"
                if target_status == RequestStatus.APPROVED
                else "Expense claim rejected by manager"
            )
            self.audits.create_log(
                request_type=AuditRequestType.EXPENSE,
                request_id=claim.id,
                actor_id=manager.id,
                actor_type=AuditActorType.USER,
                action=action,
                previous_status=RequestStatus.PENDING.value,
                new_status=target_status.value,
                reason=manager_remarks or default_reason,
            )

            self.db.commit()
            loaded = self.expenses.get_claim_by_id(claim.id)
            logger.info(
                "Expense claim transitioned",
                extra={
                    "extra_fields": {
                        "claim_id": claim.id,
                        "new_status": target_status.value,
                        "manager_id": manager.id,
                    }
                },
            )
            return self._serialize_claim(loaded or claim)
        except Exception:
            self.db.rollback()
            raise
