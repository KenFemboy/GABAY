"""System health for the Administrator (Stage 16 Phase 3). Read-only checks, plain wording.

Each check: {key, status: ok | warn | error, detail, facts}. No secrets are returned.
"""

from __future__ import annotations

import os
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

from sqlalchemy import func, select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.audit import AuditLog
from app.models.goal import Goal
from app.models.learner import Learner
from app.models.ocr import OcrJob
from app.models.user import User
from app.services import embedding_service, school_year_service
from app.services.ocr_service import tesseract_status

STALLED_MINUTES = 5


def _now() -> datetime:
    return datetime.now(UTC)


def _aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def check_database(db: Session) -> dict:
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        return {"key": "database", "status": "error", "detail": "unreachable", "facts": {}}
    try:
        version = db.execute(text("SELECT version_num FROM alembic_version")).scalar()
    except SQLAlchemyError:
        db.rollback()
        version = None
    return {"key": "database", "status": "ok", "detail": "ok", "facts": {"version": version}}


def check_reading() -> dict:
    status = tesseract_status(get_settings())
    ok = status["ocr_available"]
    return {"key": "reading", "status": "ok" if ok else "error", "detail": "ok" if ok else "missing",
            "facts": {"languages": status["ocr_languages_installed"]}}


def check_storage() -> dict:
    settings = get_settings()
    if settings.storage_backend == "local":
        root = Path(settings.storage_local_dir)
        ok = (root.exists() and os.access(root, os.W_OK)) or (not root.exists() and os.access(root.parent.resolve(), os.W_OK))
        return {"key": "storage", "status": "ok" if ok else "error", "detail": "local" if ok else "not_writable",
                "facts": {"backend": "local"}}
    ok = bool(settings.supabase_url and settings.supabase_service_role_key)
    return {"key": "storage", "status": "ok" if ok else "error", "detail": "supabase" if ok else "not_configured",
            "facts": {"backend": "supabase"}}


def check_worker(db: Session) -> dict:
    now = _now()
    queued = db.scalar(select(func.count(OcrJob.id)).where(OcrJob.status == "queued")) or 0
    running = db.scalar(select(func.count(OcrJob.id)).where(OcrJob.status == "running")) or 0
    oldest = _aware(db.scalar(select(func.min(OcrJob.queued_at)).where(OcrJob.status == "queued")))
    last = _aware(db.scalar(select(func.max(OcrJob.finished_at))))
    failed = db.scalar(select(func.count(OcrJob.id)).where(
        OcrJob.status == "failed", OcrJob.finished_at >= now - timedelta(hours=24))) or 0
    waiting_minutes = int((now - oldest).total_seconds() // 60) if oldest else 0
    if oldest and waiting_minutes >= STALLED_MINUTES:
        status, detail = "error", "stalled"  # reports are waiting: the background worker is probably not running
    elif failed:
        status, detail = "warn", "failures"
    else:
        status, detail = "ok", "busy" if queued or running else "idle"
    return {"key": "worker", "status": status, "detail": detail, "facts": {
        "waiting": queued, "reading_now": running, "oldest_wait_minutes": waiting_minutes,
        "last_finished": last.isoformat() if last else None, "failed_24h": failed}}


def check_goal_index(db: Session) -> dict:
    status = embedding_service.index_status(db, get_settings().embedding_model)
    if status.active_goals == 0:
        # The starter goal bank is loaded as drafts: the SNED Coordinator reviews and activates them.
        drafts = db.scalar(select(func.count(Goal.id)).where(Goal.status == "draft")) or 0
        return {"key": "goals", "status": "warn", "detail": "drafts_only" if drafts else "no_goals",
                "facts": {"active": 0, "ready": 0, "drafts": drafts}}
    ok = status.missing_or_stale == 0
    return {"key": "goals", "status": "ok" if ok else "warn", "detail": "ready" if ok else "updating",
            "facts": {"active": status.active_goals, "ready": status.indexed}}


def check_ai() -> dict:
    settings = get_settings()
    if not settings.evaluation_ai_enabled:
        return {"key": "ai", "status": "ok", "detail": "off", "facts": {}}
    ok = settings.evaluation_ai_configured
    return {"key": "ai", "status": "ok" if ok else "warn", "detail": "on" if ok else "missing_key", "facts": {}}


def check_school_year(db: Session, today: date | None = None) -> dict:
    today = today or date.today()
    year = school_year_service.current(db)
    if year is None:
        return {"key": "school_year", "status": "warn", "detail": "not_set",
                "facts": {"guessed": school_year_service.guess_name(today)}}
    if today > year.end_date:
        return {"key": "school_year", "status": "warn", "detail": "ended", "facts": {"current": year.name}}
    not_moved = db.scalar(select(func.count(Learner.id)).where(
        Learner.status == "active", Learner.school_year != year.name)) or 0
    return {"key": "school_year", "status": "warn" if not_moved else "ok",
            "detail": "learners_not_moved" if not_moved else "ok",
            "facts": {"current": year.name, "end_date": year.end_date.isoformat(), "learners_not_moved": not_moved}}


def check_signins(db: Session) -> dict:
    since = _now() - timedelta(hours=24)
    failed = db.scalar(select(func.count(AuditLog.id)).where(
        AuditLog.action == "auth.login_failed", AuditLog.occurred_at >= since)) or 0
    blocked = db.scalar(select(func.count(AuditLog.id)).where(
        AuditLog.action == "auth.login_throttled", AuditLog.occurred_at >= since)) or 0
    status = "warn" if blocked or failed >= 10 else "ok"
    return {"key": "signins", "status": status, "detail": "ok" if status == "ok" else "many_failures",
            "facts": {"failed_24h": failed, "blocked_24h": blocked}}


def health(db: Session) -> dict:
    checks = [check_database(db), check_reading(), check_storage(), check_worker(db), check_goal_index(db),
              check_ai(), check_school_year(db), check_signins(db)]
    worst = "error" if any(c["status"] == "error" for c in checks) else "warn" if any(c["status"] == "warn" for c in checks) else "ok"
    users = dict(db.execute(select(User.role, func.count(User.id)).where(User.status == "active").group_by(User.role)).all())
    learners = db.scalar(select(func.count(Learner.id)).where(Learner.status == "active")) or 0
    return {"status": worst, "checked_at": _now().isoformat(), "checks": checks,
            "counts": {"active_learners": learners, "active_users_by_role": users},
            "version": get_settings().app_version}
