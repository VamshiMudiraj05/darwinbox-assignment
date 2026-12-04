from datetime import date

import pytest

from app.policies.leave_policy import (
    LeavePolicyEngine,
    LeavePolicyInput,
    calculate_working_days,
)


def test_single_weekday_calculates_one_working_day() -> None:
    # 2026-12-09 is Wednesday
    calc = calculate_working_days(date(2026, 12, 9), date(2026, 12, 9))
    assert calc.total_calendar_days == 1
    assert calc.working_days == 1
    assert calc.weekend_days == 0


def test_friday_to_monday_excludes_saturday_and_sunday() -> None:
    # 2026-12-11 (Fri) to 2026-12-14 (Mon) -> 4 calendar days, 2 working days
    calc = calculate_working_days(date(2026, 12, 11), date(2026, 12, 14))
    assert calc.total_calendar_days == 4
    assert calc.working_days == 2
    assert calc.weekend_days == 2


def test_weekend_only_request_is_blocked_by_policy_engine() -> None:
    # 2026-12-12 (Sat) to 2026-12-13 (Sun)
    engine = LeavePolicyEngine()
    decision = engine.evaluate(
        LeavePolicyInput(
            start_date=date(2026, 12, 12),
            end_date=date(2026, 12, 13),
            available_balance_days=15,
        )
    )
    assert decision.allowed is False
    assert decision.code == "ZERO_WORKING_DAYS"
    assert "zero working days" in decision.reason.lower()


def test_invalid_date_range_is_blocked() -> None:
    with pytest.raises(ValueError, match="earlier than start date"):
        calculate_working_days(date(2026, 12, 15), date(2026, 12, 10))

    engine = LeavePolicyEngine()
    decision = engine.evaluate(
        LeavePolicyInput(
            start_date=date(2026, 12, 15),
            end_date=date(2026, 12, 10),
            available_balance_days=15,
        )
    )
    assert decision.allowed is False
    assert decision.code == "INVALID_DATE_RANGE"


def test_exact_available_balance_and_over_balance_policy_decisions() -> None:
    engine = LeavePolicyEngine()

    exact = engine.evaluate(
        LeavePolicyInput(
            start_date=date(2026, 12, 21),
            end_date=date(2026, 12, 25),
            available_balance_days=5,
        )
    )
    assert exact.allowed is True
    assert exact.metadata["working_days"] == 5

    over = engine.evaluate(
        LeavePolicyInput(
            start_date=date(2026, 12, 21),
            end_date=date(2026, 12, 25),
            available_balance_days=4,
        )
    )
    assert over.allowed is False
    assert over.code == "INSUFFICIENT_LEAVE_BALANCE"
    assert "4 available" in over.reason
