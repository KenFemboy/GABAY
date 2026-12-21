"""School-wide settings kept in the database (app_settings), with defaults from the environment."""

from collections.abc import Callable

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.app_setting import AppSetting
from app.models.user import User

GOAL_REVIEW_SECOND_PERSON = "goal_review_second_person"

DEFAULTS: dict[str, Callable[[], object]] = {
    GOAL_REVIEW_SECOND_PERSON: lambda: get_settings().goal_review_second_person,
}


def current(db: Session) -> dict[str, object]:
    stored = {row.key: row.value for row in db.scalars(select(AppSetting).where(AppSetting.key.in_(DEFAULTS)))}
    return {key: stored.get(key, default()) for key, default in DEFAULTS.items()}


def get(db: Session, key: str) -> object:
    row = db.get(AppSetting, key)
    return row.value if row is not None else DEFAULTS[key]()


def second_person_review(db: Session) -> bool:
    return bool(get(db, GOAL_REVIEW_SECOND_PERSON))


def update(db: Session, user: User, changes: dict[str, object]) -> dict[str, dict]:
    """Stores the changed values (not committed). Returns {key: {"from", "to"}} for what changed."""
    before = current(db)
    changed = {}
    for key, value in changes.items():
        if key not in DEFAULTS or value is None or before[key] == value:
            continue
        row = db.get(AppSetting, key)
        if row is None:
            db.add(AppSetting(key=key, value=value, updated_by=user.id))
        else:
            row.value, row.updated_by = value, user.id
        changed[key] = {"from": before[key], "to": value}
    db.flush()
    return changed
