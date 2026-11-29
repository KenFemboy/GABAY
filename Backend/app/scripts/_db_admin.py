"""Create, drop and migrate throwaway PostgreSQL databases (QA and E2E). Never the dev/live one.

Connection details come from DATABASE_URL; only the database name changes. Passwords are
never printed (URLs are shown with the password hidden).
"""

from __future__ import annotations

import os
import subprocess  # noqa: S404 - runs alembic with a fixed argument list
import sys
from pathlib import Path

from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL, make_url

from app.core.config import get_settings

BACKEND_DIR = Path(__file__).resolve().parents[2]


class UnsafeTarget(RuntimeError):
    pass


def derive_url(database: str, base: str | None = None) -> URL:
    """DATABASE_URL with the database name replaced."""
    return make_url(base or get_settings().database_url).set(database=database)


def safe_display(url: URL) -> str:
    return url.render_as_string(hide_password=True)


def ensure_safe(target: URL) -> None:
    """Refuse production and refuse the database the app normally uses."""
    settings = get_settings()
    if settings.environment == "production":
        raise UnsafeTarget("Refusing to create or reset test databases when ENVIRONMENT=production.")
    live = make_url(settings.database_url)
    if (target.host, target.port, target.database) == (live.host, live.port, live.database):
        raise UnsafeTarget(f"Refusing to touch the main database '{live.database}'. Use a separate database name.")
    if target.get_backend_name() != "postgresql":
        raise UnsafeTarget("QA and E2E databases must be PostgreSQL (pgvector is required).")


def _admin_engine(target: URL):
    return create_engine(target.set(database="postgres"), isolation_level="AUTOCOMMIT")


def exists(target: URL) -> bool:
    engine = _admin_engine(target)
    try:
        with engine.connect() as conn:
            return conn.execute(text("SELECT 1 FROM pg_database WHERE datname = :n"), {"n": target.database}).first() is not None
    finally:
        engine.dispose()


def _quoted(name: str) -> str:
    if not name.replace("_", "").isalnum():
        raise UnsafeTarget(f"Unexpected database name: {name!r}")
    return f'"{name}"'


def create_database(target: URL) -> None:
    ensure_safe(target)
    engine = _admin_engine(target)
    try:
        with engine.connect() as conn:
            conn.execute(text(f"CREATE DATABASE {_quoted(target.database)}"))
    finally:
        engine.dispose()


def drop_database(target: URL) -> None:
    ensure_safe(target)
    engine = _admin_engine(target)
    try:
        with engine.connect() as conn:
            conn.execute(text(f"DROP DATABASE IF EXISTS {_quoted(target.database)} WITH (FORCE)"))
    finally:
        engine.dispose()


def reset_database(target: URL) -> None:
    drop_database(target)
    create_database(target)


def migrate(target: URL) -> None:
    """alembic upgrade head against ``target`` (in a subprocess, so the app's cached settings stay untouched)."""
    ensure_safe(target)
    env = {**os.environ, "DATABASE_URL": target.render_as_string(hide_password=False)}
    subprocess.run(  # noqa: S603 - fixed command, no shell
        [sys.executable, "-m", "alembic", "upgrade", "head"], cwd=BACKEND_DIR, env=env, check=True,
        stdout=subprocess.DEVNULL,
    )
