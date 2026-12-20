"""Stage 15: the QA seed and the database-admin safety checks. Synthetic data only."""

from collections import Counter
from datetime import date

import pytest
from conftest import DEFAULT_PASSWORD  # noqa: F401
from sqlalchemy import func, select
from sqlalchemy.engine import make_url
from test_matching import FakeEmbedder

from app.core.config import get_settings
from app.models.audit import AuditLog
from app.models.learner import Learner
from app.models.user import User
from app.scripts import _db_admin, seed_qa


@pytest.mark.parametrize("auto_extract", [False, True])
def test_seed_qa_builds_every_profile_and_status(client, db_session, storage, monkeypatch, auto_extract):
    # Reading a report may or may not create the findings draft by itself; the seed handles both.
    monkeypatch.setattr(get_settings(), "auto_extract_after_reading", auto_extract)
    today = date.today()
    summary = seed_qa.populate(db_session, storage, FakeEmbedder(), learners=20, today=today, log=lambda *_: None)
    assert summary["learners"] == 20
    assert db_session.scalar(select(func.count()).select_from(Learner)) == 20
    assert db_session.scalar(select(func.count()).select_from(User)) == len(seed_qa.STAFF)
    assert summary["finalized_ieps"] >= 8 and summary["finalized_evaluations"] >= 1
    assert all(f"profile:{p}" in summary for p in set(seed_qa.PROFILES))

    login = client.post("/api/auth/login", json={"email": seed_qa.STAFF[1][1], "password": seed_qa.PASSWORD})
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    statuses: Counter = Counter()
    for learner in client.get("/api/learners?limit=200", headers=headers).json()["items"]:
        progress = client.get(f"/api/learners/{learner['id']}/progress/goals", headers=headers).json()
        statuses.update(g["status"]["status"] for g in progress["goals"])
    expected = {"on_track", "below_aim", "met", "no_data"}
    if (today - date(int(seed_qa.school_year_for(today)[:4]), 6, 1)).days >= 75:
        expected.add("no_recent_data")
    assert expected <= set(statuses), statuses
    # Everything went through the API, so it is audit-logged.
    actions = set(db_session.scalars(select(AuditLog.action)))
    assert {"learner.create", "document.upload", "extraction.approve", "iep.finalize", "progress.create",
            "evaluation.finalize", "learner.view"} <= actions


def test_seed_refuses_a_non_empty_database(db_session, storage, make_user):
    make_user()
    with pytest.raises(seed_qa.SeedError):
        seed_qa.populate(db_session, storage, FakeEmbedder(), learners=1, log=lambda *_: None)


def test_db_admin_refuses_the_main_database_and_production(monkeypatch):
    live = make_url(get_settings().database_url)
    with pytest.raises(_db_admin.UnsafeTarget):
        _db_admin.ensure_safe(live)
    _db_admin.ensure_safe(_db_admin.derive_url("gabay_qa"))  # a different name is fine
    with pytest.raises(_db_admin.UnsafeTarget):
        _db_admin.ensure_safe(make_url("sqlite:///other.db"))
    monkeypatch.setattr(get_settings(), "environment", "production")
    with pytest.raises(_db_admin.UnsafeTarget):
        _db_admin.ensure_safe(_db_admin.derive_url("gabay_qa"))
    with pytest.raises(_db_admin.UnsafeTarget):
        _db_admin._quoted('gabay"; DROP DATABASE x; --')


def test_progress_points_follow_the_status_rules():
    from app.services.progress_analysis import Point, goal_status

    start, end, today = date(2026, 6, 1), date(2027, 5, 31), date(2026, 11, 29)
    for kind in ("on_track", "below_aim", "met", "no_recent_data", "no_data"):
        points = [Point(d, v) for d, v in seed_qa.progress_points(kind, start, end, today)]
        status = goal_status(baseline=seed_qa.BASELINE, target=seed_qa.TARGET, start=start, end=end,
                             points=points, today=today)
        assert status.status == kind
