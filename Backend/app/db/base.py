from enum import StrEnum

from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass


LIKE_ESCAPE = "\\"


def contains_pattern(text: str) -> str:
    """Lower-cased LIKE pattern matching ``text`` anywhere, with % _ and \\ taken literally.

    Use with ``.like(pattern, escape=LIKE_ESCAPE)``.
    """
    escaped = (
        text.strip().lower()
        .replace(LIKE_ESCAPE, LIKE_ESCAPE * 2)
        .replace("%", LIKE_ESCAPE + "%")
        .replace("_", LIKE_ESCAPE + "_")
    )
    return f"%{escaped}%"


def in_list(column: str, values: type[StrEnum]) -> str:
    """SQL for a CHECK constraint that limits ``column`` to the enum's values."""
    quoted = ", ".join(f"'{v.value}'" for v in values)
    return f"{column} IN ({quoted})"
