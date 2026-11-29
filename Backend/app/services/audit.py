"""Audit helper (Stage 14): the only way the app writes to audit_logs.

Usage (inside a router or service, after the operation succeeded):

    audit.record(db, user=user, action="iep.finalize", category=AuditCategory.APPROVAL,
                 entity=("iep", iep.id), learner_id=iep.learner_id,
                 summary="Finalized IEP", details={"version": iep.version})

The row is added to the caller's session. Routers call this only after the
operation succeeded, with ``commit=True`` (most services commit their own
change first), so a failed or rejected change never leaves an audit row. When a
caller has uncommitted work, the change and its audit row commit together.

Rules:
- Never pass record text. ``sanitize`` drops secret-looking and text-looking keys,
  truncates strings and limits nesting, but callers should only pass ids, codes,
  counts, field *names* and status transitions.
- ``summary`` is a short fixed phrase written by the developer, never user input.
"""

from __future__ import annotations

import contextvars
import re
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.audit import AuditCategory, AuditLog
from app.models.user import User

MAX_STRING = 120
MAX_LIST = 20
MAX_DEPTH = 2

# Key names that may hold credentials. Matched anywhere in the key, case-insensitive.
SECRET_KEY_PATTERN = re.compile(
    r"password|passwd|token|secret|api_?key|authori[sz]ation|jwt|credential|private_key|"
    r"service_role|cookie|session",
    re.IGNORECASE,
)
# Key names that hold document or record text (exact match, case-insensitive).
TEXT_KEYS = frozenset(
    {
        "raw_text",
        "reviewed_text",
        "text",
        "ocr_text",
        "statement",
        "description",
        "note",
        "notes",
        "narrative",
        "summary_text",
        "content",
        "baseline",
        "learner_response",
        "evidence_snapshot",
        "evidence",
        "raw_response",
        "findings",
        "reason",
        "comment",
        "comments",
        "observations",
        "recommendations",
        "objective",
        "objectives",
        "body",
        "excerpt",
        "source_excerpt",
        "full_name",
        "first_name",
        "last_name",
        "middle_name",
        "birth_date",
        "address",
        "guardian_name",
        "contact",
    }
)


def _is_blocked_key(key: str) -> bool:
    k = key.lower()
    return k in TEXT_KEYS or bool(SECRET_KEY_PATTERN.search(k))


def _clean(value: Any, depth: int) -> Any:
    if value is None or isinstance(value, (bool, int, float)):
        return value
    if isinstance(value, str):
        return value if len(value) <= MAX_STRING else value[: MAX_STRING - 1] + "…"
    if isinstance(value, dict):
        if depth >= MAX_DEPTH:
            return "[nested]"
        return sanitize(value, _depth=depth + 1)
    if isinstance(value, (list, tuple, set)):
        items = [_clean(v, depth) for v in list(value)[:MAX_LIST]]
        if len(value) > MAX_LIST:
            items.append(f"…+{len(value) - MAX_LIST} more")
        return items
    return _clean(str(value), depth)


def sanitize(details: dict | None, *, _depth: int = 0) -> dict:
    """Copy of ``details`` safe to store: no secrets, no record text, bounded size."""
    if not details:
        return {}
    out: dict = {}
    for key, value in details.items():
        key = str(key)
        if _is_blocked_key(key):
            continue
        out[key] = _clean(value, _depth)
    return out


def changed_fields(obj: Any, changes: dict) -> list[str]:
    """Names of the fields in ``changes`` whose value differs from ``obj``'s current value.

    Call it *before* applying the changes. Only names are returned, never values.
    """
    names = []
    for name, new in changes.items():
        old = getattr(obj, name, None)
        if hasattr(old, "value"):  # enums
            old = old.value
        if hasattr(new, "value"):
            new = new.value
        if old != new:
            names.append(name)
    return sorted(names)


# --- request context (set by the middleware in app.main) -----------------------------


@dataclass(frozen=True)
class RequestContext:
    ip_address: str | None = None
    user_agent: str | None = None
    request_id: str | None = None


_request_context: contextvars.ContextVar[RequestContext] = contextvars.ContextVar(
    "audit_request_context", default=RequestContext()  # noqa: B039 - frozen dataclass, immutable
)


def set_request_context(ctx: RequestContext) -> contextvars.Token:
    return _request_context.set(ctx)


def reset_request_context(token: contextvars.Token) -> None:
    _request_context.reset(token)


def current_request_context() -> RequestContext:
    return _request_context.get()


# --- writing ---------------------------------------------------------------------------


def record(
    db: Session,
    *,
    user: User | None,
    action: str,
    category: AuditCategory | str,
    summary: str,
    entity: tuple[str, int | None] | None = None,
    learner_id: int | None = None,
    details: dict | None = None,
    actor_label: str | None = None,
    commit: bool = False,
) -> AuditLog:
    """Add one audit row to ``db``. Commits only when ``commit=True``."""
    ctx = current_request_context()
    entity_type, entity_id = entity if entity else (None, None)
    row = AuditLog(
        occurred_at=datetime.now(UTC),
        actor_user_id=user.id if user else None,
        actor_name=(user.name if user else (actor_label or "anonymous"))[:160],
        actor_role=user.role if user else None,
        category=AuditCategory(category).value,
        action=action[:64],
        entity_type=entity_type,
        entity_id=entity_id,
        learner_id=learner_id,
        summary=summary[:300],
        details=sanitize(details),
        ip_address=(ctx.ip_address or None) and ctx.ip_address[:45],
        user_agent=(ctx.user_agent or None) and ctx.user_agent[:200],
        request_id=ctx.request_id,
    )
    db.add(row)
    if commit:
        db.commit()
    return row


def recent_failed_logins(db: Session, email: str, minutes: int) -> int:
    """Failed sign-ins for ``email`` (normalized) in the last ``minutes``. Used for throttling."""
    since = datetime.now(UTC) - timedelta(minutes=minutes)
    stmt = select(func.count()).select_from(AuditLog).where(
        AuditLog.action == "auth.login_failed",
        AuditLog.occurred_at >= since,
        AuditLog.details["email"].as_string() == email,
    )
    return db.scalar(stmt) or 0


def recently_recorded(db: Session, *, user: User, action: str, learner_id: int | None, minutes: int) -> bool:
    """True if ``user`` already has an ``action`` row for this learner in the last ``minutes``.

    Used to keep repeated sensitive reads (the profile page re-fetches its summary
    after every change) from flooding the log with identical rows.
    """
    since = datetime.now(UTC) - timedelta(minutes=minutes)
    stmt = select(AuditLog.id).where(
        AuditLog.actor_user_id == user.id, AuditLog.action == action,
        AuditLog.learner_id == learner_id, AuditLog.occurred_at >= since,
    ).limit(1)
    return db.scalar(stmt) is not None
