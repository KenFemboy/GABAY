"""The school's calendar: which day a moment belongs to (SCHOOL_TIMEZONE, default Asia/Manila)."""

from datetime import UTC, date, datetime, time, timedelta
from functools import lru_cache
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.core.config import get_settings


@lru_cache
def _zone(name: str) -> ZoneInfo:
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError) as exc:
        raise RuntimeError(f"SCHOOL_TIMEZONE {name!r} is not a known time zone.") from exc


def school_zone() -> ZoneInfo:
    return _zone(get_settings().school_timezone)


def start_of_day(day: date) -> datetime:
    """Midnight at the school on ``day``, in UTC (stored times are UTC; SQLite compares them as text)."""
    return datetime.combine(day, time.min, school_zone()).astimezone(UTC)


def end_of_day(day: date) -> datetime:
    """Midnight at the school after ``day`` (exclusive end)."""
    return start_of_day(day + timedelta(days=1))
