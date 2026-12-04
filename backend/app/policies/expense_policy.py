from collections import defaultdict
from dataclasses import dataclass
from datetime import date

from app.models.enums import ExpenseCategory
from app.policies.base import PolicyDecision
from app.utils.money import format_inr

FOOD_DAILY_CAP_PAISE = 80_000  # INR 800.00
TRAVEL_DAILY_CAP_PAISE = 250_000  # INR 2,500.00
AUTO_APPROVAL_THRESHOLD_PAISE = 150_000  # INR 1,500.00

CATEGORY_DAILY_CAPS_PAISE: dict[ExpenseCategory, int] = {
    ExpenseCategory.FOOD: FOOD_DAILY_CAP_PAISE,
    ExpenseCategory.TRAVEL: TRAVEL_DAILY_CAP_PAISE,
}


@dataclass(frozen=True)
class ExpensePolicyItemInput:
    """Single expense line item evaluated by the deterministic policy engine."""

    category: ExpenseCategory
    expense_date: date
    amount_paise: int


@dataclass(frozen=True)
class ExpensePolicyInput:
    """Inputs for deterministic expense policy evaluation (all money in integer paise)."""

    items: list[ExpensePolicyItemInput]
    existing_daily_totals_paise: dict[tuple[ExpenseCategory, date], int]


class ExpensePolicyEngine:
    """Deterministic, DB-independent expense policy evaluator using exact integer paise."""

    def evaluate(self, payload: ExpensePolicyInput) -> PolicyDecision:
        if not payload.items:
            return PolicyDecision(
                allowed=False,
                code="NO_EXPENSE_ITEMS",
                reason="At least one valid FOOD or TRAVEL expense item is required.",
            )

        grouped_submitted: dict[tuple[ExpenseCategory, date], int] = defaultdict(int)
        total_paise = 0

        for item in payload.items:
            if item.amount_paise <= 0:
                return PolicyDecision(
                    allowed=False,
                    code="INVALID_EXPENSE_AMOUNT",
                    reason="All expense line item amounts must be greater than zero.",
                )
            if item.category not in CATEGORY_DAILY_CAPS_PAISE:
                return PolicyDecision(
                    allowed=False,
                    code="UNSUPPORTED_EXPENSE_CATEGORY",
                    reason=f"Unsupported expense category: {item.category}.",
                )
            grouped_submitted[(item.category, item.expense_date)] += item.amount_paise
            total_paise += item.amount_paise

        daily_breakdown: list[dict[str, object]] = []

        for (category, exp_date), submitted_paise in sorted(
            grouped_submitted.items(),
            key=lambda entry: (entry[0][1], entry[0][0].value),
        ):
            prior_paise = payload.existing_daily_totals_paise.get((category, exp_date), 0)
            combined_paise = prior_paise + submitted_paise
            cap_paise = CATEGORY_DAILY_CAPS_PAISE[category]

            daily_breakdown.append(
                {
                    "category": category.value,
                    "expense_date": exp_date.isoformat(),
                    "submitted_paise": submitted_paise,
                    "existing_paise": prior_paise,
                    "combined_paise": combined_paise,
                    "daily_cap_paise": cap_paise,
                }
            )

            if combined_paise > cap_paise:
                return PolicyDecision(
                    allowed=False,
                    code="DAILY_LIMIT_EXCEEDED",
                    reason=(
                        f"{category.value} expenses on {exp_date.isoformat()} total "
                        f"{format_inr(combined_paise)} (submitted {format_inr(submitted_paise)} "
                        f"plus existing pending/approved {format_inr(prior_paise)}), exceeding "
                        f"the daily cap of {format_inr(cap_paise)}."
                    ),
                    metadata={
                        "total_amount_paise": total_paise,
                        "daily_breakdown": daily_breakdown,
                    },
                )

        if total_paise <= AUTO_APPROVAL_THRESHOLD_PAISE:
            return PolicyDecision(
                allowed=True,
                code="EXPENSE_AUTO_APPROVED",
                reason=(
                    f"Valid expense claim of {format_inr(total_paise)} is within all daily caps "
                    f"and at or below {format_inr(AUTO_APPROVAL_THRESHOLD_PAISE)}; "
                    "automatically approved."
                ),
                requires_manager_approval=False,
                auto_approved=True,
                metadata={
                    "total_amount_paise": total_paise,
                    "auto_approval_threshold_paise": AUTO_APPROVAL_THRESHOLD_PAISE,
                    "daily_breakdown": daily_breakdown,
                },
            )

        return PolicyDecision(
            allowed=True,
            code="EXPENSE_REQUIRES_MANAGER_APPROVAL",
            reason=(
                f"Valid expense claim of {format_inr(total_paise)} is within all daily caps "
                f"and exceeds {format_inr(AUTO_APPROVAL_THRESHOLD_PAISE)}; "
                "routed for manager approval."
            ),
            requires_manager_approval=True,
            auto_approved=False,
            metadata={
                "total_amount_paise": total_paise,
                "auto_approval_threshold_paise": AUTO_APPROVAL_THRESHOLD_PAISE,
                "daily_breakdown": daily_breakdown,
            },
        )
