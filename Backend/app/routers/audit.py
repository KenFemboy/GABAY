"""Audit viewer and record history API (Stage 14).

- /api/audit and /api/audit/export.csv: System Admin (all events) and SNED
  Coordinator (learner and record events; no sign-in or account events).
- /api/audit/history: the history of one record, for anyone who can see it.

There is deliberately no route that edits or deletes audit rows.
"""

import csv
import io
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import UTC, date, datetime
from typing import Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import Select, distinct, func, or_, select
from sqlalchemy.orm import Session

from app.core.errors import APIError, forbidden
from app.core.permissions import get_current_user, require_roles
from app.core.school_time import end_of_day, start_of_day
from app.db.base import LIKE_ESCAPE, contains_pattern
from app.db.session import get_db
from app.models.audit import AuditCategory, AuditLog
from app.models.learner import Learner
from app.models.user import Role, User
from app.schemas.audit import (
    ActorOption,
    AuditList,
    AuditOptions,
    AuditRead,
    HistoryItem,
    HistoryList,
)
from app.services import (
    assessment_service,
    audit,
    evaluation_service,
    extraction_service,
    goal_service,
    iep_service,
    ilaw_service,
    learner_service,
    progress_service,
)

router = APIRouter(prefix="/api/audit", tags=["audit"])

require_audit_viewers = require_roles(Role.SYSTEM_ADMIN, Role.SNED_COORDINATOR)

# The Coordinator does not see sign-in or account-administration events.
COORDINATOR_HIDDEN = (AuditCategory.AUTH.value, AuditCategory.ADMIN.value)
EXPORT_LIMIT = 50_000

HistoryType = Literal[
    "learner", "assessment", "extraction", "iep", "evaluation", "goal", "ilaw_entry", "progress_record", "user"
]


@dataclass
class AuditFilters:
    date_from: date | None
    date_to: date | None
    actor: int | None
    category: AuditCategory | None
    action: str | None
    learner_id: int | None
    entity_type: str | None
    entity_id: int | None
    q: str | None

    def as_details(self) -> dict:
        return {k: (v.isoformat() if isinstance(v, date) else (v.value if hasattr(v, "value") else v))
                for k, v in self.__dict__.items() if v is not None}


def audit_filters(
    date_from: date | None = Query(default=None, alias="from"),
    date_to: date | None = Query(default=None, alias="to"),
    actor: int | None = None,
    category: AuditCategory | None = None,
    action: str | None = Query(default=None, max_length=64),
    learner_id: int | None = None,
    entity_type: str | None = Query(default=None, max_length=32),
    entity_id: int | None = None,
    q: str | None = Query(default=None, max_length=100),
) -> AuditFilters:
    if date_from and date_to and date_from > date_to:
        raise APIError(422, "validation_error", "The request data is invalid.",
                       details=[{"field": "from", "message": "Start date must be on or before the end date."}])
    return AuditFilters(date_from, date_to, actor, category, action, learner_id, entity_type, entity_id,
                        (q or "").strip() or None)


def _query(user: User, f: AuditFilters) -> Select:
    stmt = select(AuditLog)
    if user.role != Role.SYSTEM_ADMIN.value:
        stmt = stmt.where(AuditLog.category.not_in(COORDINATOR_HIDDEN))
    if f.date_from:
        stmt = stmt.where(AuditLog.occurred_at >= start_of_day(f.date_from))  # school days, not UTC days
    if f.date_to:
        stmt = stmt.where(AuditLog.occurred_at < end_of_day(f.date_to))
    if f.actor is not None:
        stmt = stmt.where(AuditLog.actor_user_id == f.actor)
    if f.category:
        stmt = stmt.where(AuditLog.category == f.category.value)
    if f.action:
        stmt = stmt.where(AuditLog.action == f.action)
    if f.learner_id is not None:
        stmt = stmt.where(AuditLog.learner_id == f.learner_id)
    if f.entity_type:
        stmt = stmt.where(AuditLog.entity_type == f.entity_type)
    if f.entity_id is not None:
        stmt = stmt.where(AuditLog.entity_id == f.entity_id)
    if f.q:
        like = contains_pattern(f.q)
        stmt = stmt.where(or_(func.lower(AuditLog.summary).like(like, escape=LIKE_ESCAPE),
                              func.lower(AuditLog.action).like(like, escape=LIKE_ESCAPE),
                              func.lower(AuditLog.actor_name).like(like, escape=LIKE_ESCAPE)))
    return stmt


def _learner_names(db: Session, user: User, rows: list[AuditLog]) -> dict[int, tuple[str, str]]:
    """Learner code and name per id. Empty for the Administrator: learner pages are closed to that role,
    so the log says "a learner (ID 142)" instead."""
    ids = {r.learner_id for r in rows if r.learner_id is not None}
    if not ids or user.role == Role.SYSTEM_ADMIN.value:
        return {}
    found = db.scalars(select(Learner).where(Learner.id.in_(ids)))
    return {lr.id: (lr.learner_code, lr.full_name) for lr in found}


def _learner_label(row: AuditLog, names: dict[int, tuple[str, str]]) -> str:
    """The CSV's learner column: "Name (CODE)", or "a learner (ID 142)" without a name."""
    if row.learner_id is None:
        return ""
    if row.learner_id in names:
        code, name = names[row.learner_id]
        return f"{name} ({code})"
    return f"a learner (ID {row.learner_id})"


def _read(row: AuditLog, names: dict[int, tuple[str, str]]) -> AuditRead:
    code, name = names.get(row.learner_id, (None, None)) if row.learner_id is not None else (None, None)
    return AuditRead.model_validate(row).model_copy(update={"learner_code": code, "learner_name": name})


@router.get("", response_model=AuditList)
def list_audit(
    f: AuditFilters = Depends(audit_filters),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    user: User = Depends(require_audit_viewers),
) -> AuditList:
    stmt = _query(user, f)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(db.scalars(stmt.order_by(AuditLog.occurred_at.desc(), AuditLog.id.desc()).offset(offset).limit(limit)))
    names = _learner_names(db, user, rows)
    return AuditList(items=[_read(r, names) for r in rows], total=total)


@router.get("/options", response_model=AuditOptions)
def audit_options(db: Session = Depends(get_db), user: User = Depends(require_audit_viewers)) -> AuditOptions:
    """Values for the viewer's filter selects (only those present in the visible log)."""
    base = _query(user, AuditFilters(None, None, None, None, None, None, None, None, None)).subquery()
    actions = sorted(a for a in db.scalars(select(distinct(base.c.action))) if a)
    entity_types = sorted(t for t in db.scalars(select(distinct(base.c.entity_type))) if t)
    actor_ids = {i for i in db.scalars(select(distinct(base.c.actor_user_id))) if i is not None}
    actors = (
        [ActorOption(id=u.id, name=u.name) for u in db.scalars(select(User).where(User.id.in_(actor_ids)).order_by(User.name))]
        if actor_ids else []
    )
    categories = [c.value for c in AuditCategory
                  if user.role == Role.SYSTEM_ADMIN.value or c.value not in COORDINATOR_HIDDEN]
    return AuditOptions(categories=categories, actions=actions, entity_types=entity_types, actors=actors)


CSV_COLUMNS = ["id", "occurred_at", "actor_user_id", "actor_name", "actor_role", "category", "action",
               "entity_type", "entity_id", "learner_id", "learner", "summary", "details", "ip_address", "user_agent",
               "request_id"]


def _csv_cell(value) -> str:
    text = "" if value is None else (value.isoformat() if isinstance(value, datetime) else str(value))
    # Stop spreadsheet formula injection when the file is opened in Excel.
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


@router.get("/export.csv")
def export_csv(
    f: AuditFilters = Depends(audit_filters),
    db: Session = Depends(get_db),
    user: User = Depends(require_audit_viewers),
) -> StreamingResponse:
    stmt = _query(user, f).order_by(AuditLog.occurred_at.desc(), AuditLog.id.desc()).limit(EXPORT_LIMIT)
    rows = list(db.scalars(stmt))
    names = _learner_names(db, user, rows)
    audit.record(db, user=user, action="audit.export", category=AuditCategory.ACCESS,
                 summary="Exported audit log (CSV)", details={"filters": f.as_details(), "rows": len(rows)},
                 commit=True)

    def generate() -> Iterator[str]:
        buffer = io.StringIO()
        writer = csv.writer(buffer)
        writer.writerow(CSV_COLUMNS)
        for row in rows:
            writer.writerow([_csv_cell(_learner_label(row, names) if c == "learner" else getattr(row, c))
                             for c in CSV_COLUMNS])
            yield buffer.getvalue()
            buffer.seek(0)
            buffer.truncate()
        yield buffer.getvalue()

    stamp = datetime.now(UTC).strftime("%Y%m%d-%H%M")
    return StreamingResponse(
        generate(), media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="gabay-audit-{stamp}.csv"',
                 "Cache-Control": "private, no-store"},
    )


# --- Record history ---------------------------------------------------------------------------


def _check_visible(db: Session, user: User, entity_type: str, entity_id: int) -> None:
    """Raise 403/404 unless ``user`` may see the record. Same rules as the record's own routes."""
    if user.role == Role.SYSTEM_ADMIN.value:
        return  # the Admin already sees every audit event in the viewer
    if entity_type == "user":
        raise forbidden()
    if entity_type == "learner":
        learner_service.get_visible_learner(db, entity_id, user)
    elif entity_type == "assessment":
        assessment_service.get_visible_assessment(db, entity_id, user)
    elif entity_type == "extraction":
        extraction_service.get_visible_version(db, entity_id, user)
    elif entity_type == "iep":
        learner_service.get_visible_learner(db, iep_service.get_iep(db, entity_id).learner_id, user)
    elif entity_type == "evaluation":
        learner_service.get_visible_learner(db, evaluation_service.get_evaluation(db, entity_id).learner_id, user)
    elif entity_type == "ilaw_entry":
        learner_service.get_visible_learner(db, ilaw_service.get_entry(db, entity_id).learner_id, user)
    elif entity_type == "progress_record":
        learner_service.get_visible_learner(db, progress_service.get_record(db, entity_id).learner_id, user)
    elif entity_type == "goal":
        goal_service.get_goal(db, entity_id, manager=user.role == Role.SNED_COORDINATOR.value)


@router.get("/history", response_model=HistoryList)
def record_history(
    entity_type: HistoryType,
    entity_id: int,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> HistoryList:
    """Who did what to one record. For a learner: every event about that learner, from all modules."""
    _check_visible(db, user, entity_type, entity_id)
    if entity_type == "learner":
        stmt = select(AuditLog).where(AuditLog.learner_id == entity_id)
    else:
        stmt = select(AuditLog).where(AuditLog.entity_type == entity_type, AuditLog.entity_id == entity_id)
    if user.role != Role.SYSTEM_ADMIN.value:
        stmt = stmt.where(AuditLog.category.not_in(COORDINATOR_HIDDEN))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(stmt.order_by(AuditLog.occurred_at.desc(), AuditLog.id.desc()).offset(offset).limit(limit))
    return HistoryList(items=[HistoryItem.model_validate(r) for r in rows], total=total)
