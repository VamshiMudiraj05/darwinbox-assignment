from datetime import UTC, datetime


def current_utc_timestamp() -> datetime:
    """Return the current UTC datetime."""
    return datetime.now(UTC)
