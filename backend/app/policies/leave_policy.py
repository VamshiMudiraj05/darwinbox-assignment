from dataclasses import dataclass
from datetime import date, timedelta

from app.policies.base import PolicyDecision


@dataclass(frozen=True)
class WorkingDaysCalculation:
    """Breakdown of calendar, working (Mon-Fri), and weekend days for a date range."""

    start_date: date
    end_date: date
    total_calendar_days: int
    working_days: int
    weekend_days: int


@dataclass(frozen=True)
class LeavePolicyInput:
    """Inputs evaluated deterministically by the leave policy engine."""

    start_date: date
    end_date: date
    available_balance_days: int
    overlapping_requests_count: int = 0


def calculate_working_days(start_date: date, end_date: date) -> WorkingDaysCalculation:
    """Calculate inclusive working days between start_date and end_date, excluding Sat/Sun."""
    if end_date < start_date:
        raise ValueError("End date cannot be earlier than start date.")

    total_days = (end_date - start_date).days + 1
    working_days = 0
    weekend_days = 0

    for offset in range(total_days):
        current = start_date + timedelta(days=offset)
        # Monday=0 .. Friday=4 are working days; Saturday=5, Sunday=6 are weekends
        if current.weekday() < 5:
            working_days += 1
        else:
            weekend_days += 1

    return WorkingDaysCalculation(
        start_date=start_date,
        end_date=end_date,
        total_calendar_days=total_days,
        working_days=working_days,
        weekend_days=weekend_days,
    )


class LeavePolicyEngine:
    """Deterministic, DB-independent leave request policy evaluator."""

    def evaluate(self, payload: LeavePolicyInput) -> PolicyDecision:
        if payload.end_date < payload.start_date:
            return PolicyDecision(
                allowed=False,
                code="INVALID_DATE_RANGE",
                reason="End date cannot be earlier than start date.",
                metadata={
                    "start_date": payload.start_date.isoformat(),
                    "end_date": payload.end_date.isoformat(),
                },
            )

        calc = calculate_working_days(payload.start_date, payload.end_date)

        if calc.working_days <= 0:
            return PolicyDecision(
                allowed=False,
                code="ZERO_WORKING_DAYS",
                reason=(
                    "The selected date range contains zero working days because "
                    "Saturdays and Sundays are excluded."
                ),
                metadata={
                    "total_calendar_days": calc.total_calendar_days,
                    "working_days": calc.working_days,
                    "weekend_days": calc.weekend_days,
                },
            )

        if payload.overlapping_requests_count > 0:
            return PolicyDecision(
                allowed=False,
                code="OVERLAPPING_LEAVE_REQUEST",
                reason=(
                    f"You already have a pending or approved leave request overlapping "
                    f"{payload.start_date.isoformat()} to {payload.end_date.isoformat()}."
                ),
                metadata={
                    "working_days": calc.working_days,
                    "overlapping_requests_count": payload.overlapping_requests_count,
                },
            )

        if payload.available_balance_days < 0 or calc.working_days > payload.available_balance_days:
            available = max(payload.available_balance_days, 0)
            return PolicyDecision(
                allowed=False,
                code="INSUFFICIENT_LEAVE_BALANCE",
                reason=(
                    f"Requested {calc.working_days} working day(s), but only "
                    f"{available} available leave day(s) remain."
                ),
                metadata={
                    "working_days": calc.working_days,
                    "available_balance_days": payload.available_balance_days,
                },
            )

        return PolicyDecision(
            allowed=True,
            code="LEAVE_POLICY_PASSED",
            reason="Leave request satisfies all balance, calendar, and overlap policies.",
            requires_manager_approval=True,
            auto_approved=False,
            metadata={
                "total_calendar_days": calc.total_calendar_days,
                "working_days": calc.working_days,
                "weekend_days": calc.weekend_days,
            },
        )
