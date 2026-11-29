"""Start the API (with the OCR worker in a background thread) on a fresh E2E database.

    python -m app.scripts.e2e_server            # used by Frontend/playwright.config.js

Steps: drop and recreate ``gabay_e2e`` (or E2E_DATABASE_URL), migrate, create one user per
role (password E2E_PASSWORD), load and index the starter goal bank, then serve on port 8001
with local storage in Backend/storage_e2e and AI drafting off. The database URL (and its
password) never leaves this process. Refuses production and the main database.
"""

from __future__ import annotations

import os
import shutil
import sys
import threading
import time
from pathlib import Path

from app.core.config import Settings, get_settings

BACKEND_DIR = Path(__file__).resolve().parents[2]
PORT = int(os.environ.get("E2E_API_PORT", "8001"))
FRONTEND = os.environ.get("E2E_FRONTEND_ORIGIN", "http://localhost:5174")
PASSWORD = "e2e-only-password-2026"  # noqa: S105 - throwaway E2E accounts
USERS = [
    ("E2E Administrator", "e2e.admin@example.test", "system_admin"),
    ("E2E Coordinator", "e2e.coordinator@example.test", "sned_coordinator"),
    ("E2E Teacher", "e2e.teacher@example.test", "teacher"),
    ("E2E Other Teacher", "e2e.other@example.test", "teacher"),
    ("E2E School Head", "e2e.head@example.test", "school_head"),
]


def _target_url() -> str:
    from sqlalchemy.engine import make_url

    base = Settings().database_url
    return os.environ.get("E2E_DATABASE_URL") or make_url(base).set(database="gabay_e2e").render_as_string(
        hide_password=False)


def _configure_environment(target: str) -> None:
    """Point this process at the E2E database (after it was prepared) before the app starts."""
    storage = BACKEND_DIR / "storage_e2e"
    shutil.rmtree(storage, ignore_errors=True)
    os.environ.update({
        "DATABASE_URL": target,
        "STORAGE_BACKEND": "local",
        "STORAGE_LOCAL_DIR": str(storage),
        "EVALUATION_AI_ENABLED": "false",
        "FRONTEND_ORIGIN": FRONTEND,
        "PUBLIC_API_URL": f"http://localhost:{PORT}",
        "LOGIN_MAX_FAILURES": "50",
    })
    os.environ.setdefault("ENVIRONMENT", "development")
    get_settings.cache_clear()


def _prepare_database(target_url: str) -> None:
    """Runs while the settings still point at the main database, so _db_admin's checks apply."""
    from sqlalchemy import create_engine, select
    from sqlalchemy.engine import make_url
    from sqlalchemy.orm import Session

    from app.core.security import hash_password
    from app.models.goal import Goal
    from app.models.user import User
    from app.scripts import _db_admin
    from app.scripts.seed_goal_bank import seed as seed_goal_bank
    from app.services import embedding_service

    target = make_url(target_url)
    _db_admin.ensure_safe(target)  # refuses production and the main database
    if _db_admin.exists(target):
        _db_admin.drop_database(target)
    _db_admin.create_database(target)
    _db_admin.migrate(target)

    engine = create_engine(target)
    with Session(engine) as db:
        for name, email, role in USERS:
            db.add(User(name=name, email=email, role=role, status="active", token_version=0,
                        password_hash=hash_password(PASSWORD)))
        db.commit()
        seed_goal_bank(db)
        for goal in db.scalars(select(Goal)):
            goal.status = "active"
        db.commit()
        result = embedding_service.reindex(db, embedding_service.get_embedder())
        print(f"E2E database ready: {len(USERS)} users, goal bank indexed ({result})", flush=True)
    engine.dispose()


def _worker_loop(stop: threading.Event) -> None:
    from app.db.session import SessionLocal
    from app.services.ocr_service import TesseractEngine
    from app.services.storage_service import get_storage
    from app.workers.ocr_worker import process_one

    settings = get_settings()
    storage, engine = get_storage(), TesseractEngine(settings)
    while not stop.is_set():
        try:
            if not process_one(SessionLocal, storage, engine, settings):
                time.sleep(0.5)
        except Exception as exc:  # noqa: BLE001 - keep the E2E worker alive
            print(f"E2E worker error: {exc.__class__.__name__}", file=sys.stderr, flush=True)
            time.sleep(1)


def main() -> None:
    target = _target_url()
    _prepare_database(target)
    _configure_environment(target)
    import uvicorn

    stop = threading.Event()
    threading.Thread(target=_worker_loop, args=(stop,), daemon=True, name="e2e-ocr-worker").start()
    try:
        uvicorn.run("app.main:app", host="127.0.0.1", port=PORT, log_level="warning")
    finally:
        stop.set()


if __name__ == "__main__":
    main()
