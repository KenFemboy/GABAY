"""Activity templates: each teacher's own, at most 30, never shared."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import conflict, not_found
from app.models.activity_template import MAX_TEMPLATES, ActivityTemplate
from app.models.user import User


def mine(db: Session, user: User) -> list[ActivityTemplate]:
    return list(db.scalars(select(ActivityTemplate).where(ActivityTemplate.owner_id == user.id)
                           .order_by(func.lower(ActivityTemplate.title), ActivityTemplate.id)))


def get_mine(db: Session, user: User, template_id: int) -> ActivityTemplate:
    """Someone else's template answers 404, like one that does not exist."""
    template = db.get(ActivityTemplate, template_id)
    if template is None or template.owner_id != user.id:
        raise not_found("The template was not found.")
    return template


def _skills(skills: list[dict]) -> list[dict]:
    """Without empty entries and repeats (same area and skill, ignoring case)."""
    seen, out = set(), []
    for s in skills:
        key = ((s.get("domain") or "").casefold(), (s.get("skill") or "").casefold())
        if key != ("", "") and key not in seen:
            seen.add(key)
            out.append({"domain": s.get("domain"), "skill": s.get("skill")})
    return out


def _check_title(db: Session, user: User, title: str, exclude: int | None = None) -> None:
    same = select(ActivityTemplate.id).where(ActivityTemplate.owner_id == user.id,
                                             func.lower(ActivityTemplate.title) == title.lower())
    if exclude is not None:
        same = same.where(ActivityTemplate.id != exclude)
    if db.scalar(same) is not None:
        raise conflict("duplicate_template", f"You already have a template called “{title}”.")


def create(db: Session, user: User, data: dict) -> ActivityTemplate:
    count = db.scalar(select(func.count()).select_from(ActivityTemplate).where(ActivityTemplate.owner_id == user.id))
    if count >= MAX_TEMPLATES:
        raise conflict("template_limit", f"You have {MAX_TEMPLATES} templates, the most allowed. Delete one first.")
    _check_title(db, user, data["title"])
    template = ActivityTemplate(owner_id=user.id, title=data["title"], description=data.get("description") or "",
                                skills=_skills(data.get("skills") or []))
    db.add(template)
    db.flush()
    return template


def update(db: Session, user: User, template: ActivityTemplate, changes: dict) -> ActivityTemplate:
    if changes.get("title") is not None:
        _check_title(db, user, changes["title"], exclude=template.id)
        template.title = changes["title"]
    if changes.get("description") is not None:
        template.description = changes["description"]
    if changes.get("skills") is not None:
        template.skills = _skills(changes["skills"])
    db.flush()
    return template
