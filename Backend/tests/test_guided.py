"""Stage 16 Phase 2: findings ready after reading, refresh, Strong/Possible matches, quick log."""

import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import sessionmaker
from test_home import NoOcr, add_report, new_learner
from test_iep import complete, create, prepared  # noqa: F401
from test_ilaw import active, log  # noqa: F401
from test_matching import (  # noqa: F401
    FakeEmbedder,
    bank,
    coord_headers,
    coordinator,
    embedder,
    learner_with_needs,
)

from app.core.config import get_settings
from app.models.audit import AuditLog
from app.models.extraction import ExtractionVersion
from app.models.ilaw import IlawEntry
from app.models.progress import ProgressRecord
from app.models.user import Role
from app.workers.ocr_worker import process_one

IN_PERIOD = "2026-03-02"  # inside the 2025-2026 IEP period used by the fixtures


# --- Findings ready after reading ------------------------------------------------------------


def test_findings_are_found_right_after_reading(client, coord_headers, storage, db_session, monkeypatch):
    monkeypatch.setattr(get_settings(), "auto_extract_after_reading", True)
    learner = new_learner(client, coord_headers, "AUTOX-1")
    aid = add_report(client, coord_headers, learner["id"], storage, db_session)
    versions = client.get(f"/api/assessments/{aid}/extractions", headers=coord_headers).json()["items"]
    assert len(versions) == 1 and versions[0]["status"] == "draft" and versions[0]["finding_count"] > 0
    row = db_session.scalar(select(AuditLog).where(AuditLog.action == "extraction.run"))
    assert row.details["automatic"] is True and row.learner_id == learner["id"]
    # The report is not marked done until a person approves.
    assert client.get(f"/api/assessments/{aid}", headers=coord_headers).json()["processing_status"] != "finalized"
    approved = client.post(f"/api/extractions/{versions[0]['id']}/approve", headers=coord_headers)
    assert approved.status_code == 200
    assert client.get(f"/api/assessments/{aid}", headers=coord_headers).json()["processing_status"] == "finalized"
    assert db_session.scalar(select(AuditLog).where(AuditLog.action == "assessment.status")).details["status"]["to"] \
        == "finalized"


def test_refresh_after_a_text_fix(client, coord_headers, storage, db_session):
    learner = new_learner(client, coord_headers, "REFR-1")
    aid = add_report(client, coord_headers, learner["id"], storage, db_session)
    v1 = client.post(f"/api/assessments/{aid}/extractions", headers=coord_headers).json()
    r = client.put(f"/api/assessments/{aid}/ocr/pages/1", headers=coord_headers,
                   json={"reviewed_text": "II. STRENGTHS\n- Loves building with blocks."})
    assert r.status_code == 200
    assert client.get(f"/api/extractions/{v1['id']}", headers=coord_headers).json()["is_stale"] is True
    v2 = client.post(f"/api/extractions/{v1['id']}/refresh", headers=coord_headers)
    assert v2.status_code == 200, v2.text
    assert v2.json()["is_stale"] is False
    assert db_session.scalar(select(func.count(ExtractionVersion.id))) == 1  # the old draft is gone
    assert any("blocks" in f["text"] for f in v2.json()["findings"])


# --- Strong / Possible matches ----------------------------------------------------------------------


@pytest.fixture
def matched(client, coord_headers, bank, learner_with_needs, embedder):
    learner = learner_with_needs(code="STRONG-1")
    run = client.post(f"/api/learners/{learner['id']}/matching-runs", headers=coord_headers, json={"min_score": 0}).json()
    return learner, run


def test_suggestions_are_labelled_strong_or_possible(client, coord_headers, matched, monkeypatch):
    learner, run = matched
    monkeypatch.setattr(get_settings(), "match_strong_score", 0.0)
    detail = client.get(f"/api/matching-runs/{run['id']}", headers=coord_headers).json()
    for need in detail["needs"]:
        for s in need["suggestions"]:
            assert s["strength"] == ("strong" if s["rank"] == 1 else "possible")
    monkeypatch.setattr(get_settings(), "match_strong_score", 1.0)
    detail = client.get(f"/api/matching-runs/{run['id']}", headers=coord_headers).json()
    assert {s["strength"] for n in detail["needs"] for s in n["suggestions"]} == {"possible"}


def test_accept_all_strong_matches(client, coord_headers, matched, monkeypatch, db_session, make_user, login):
    learner, run = matched
    monkeypatch.setattr(get_settings(), "match_strong_score", 0.0)
    needs_with_suggestions = sum(1 for n in run["needs"] if n["suggestions"])
    r = client.post(f"/api/matching-runs/{run['id']}/accept-strong", headers=coord_headers)
    assert r.status_code == 200, r.text
    ids = r.json()["accepted_ids"]
    assert len(ids) == needs_with_suggestions
    selected = client.get(f"/api/learners/{learner['id']}/selected-goals", headers=coord_headers).json()["items"]
    assert sorted(s["id"] for s in selected) == sorted(ids)
    # Nothing left to accept; undo is the normal reset.
    assert client.post(f"/api/matching-runs/{run['id']}/accept-strong", headers=coord_headers).json()["accepted_ids"] == []
    assert client.post(f"/api/recommendations/{ids[0]}/reset", headers=coord_headers).status_code == 200
    row = db_session.scalar(select(AuditLog).where(AuditLog.action == "recommendation.accept_strong"))
    assert row.details["count"] == len(ids)

    stranger = login(make_user(Role.TEACHER))
    assert client.post(f"/api/matching-runs/{run['id']}/accept-strong", headers=stranger).status_code == 404
    head = login(make_user(Role.SCHOOL_HEAD))
    assert client.post(f"/api/matching-runs/{run['id']}/accept-strong", headers=head).status_code == 403


# --- Quick log ----------------------------------------------------------------------------------------


def _percent_goal(iep):
    return next(g for g in iep["goals"] if g["measurement_method"] == "percent_accuracy")


def test_quick_log_creates_activity_link_and_progress(client, coord_headers, active, make_user, login, db_session):
    learner, iep = active(code="QL-1")
    goal = _percent_goal(iep)
    teacher = make_user(Role.TEACHER)
    client.post(f"/api/learners/{learner['id']}/assignments", headers=coord_headers, json={"user_id": teacher.id})
    headers = login(teacher)
    r = client.post(f"/api/learners/{learner['id']}/quick-log", headers=headers, json={
        "activity_date": IN_PERIOD, "title": "Subtraction with counters",
        "description": "Practised two-digit subtraction using counters.", "iep_goal_id": goal["id"],
        "correct": 6, "total": 10, "note": "Needed two reminders."})
    assert r.status_code == 201, r.text
    data = r.json()
    links = [a for a in data["entry"]["alignments"] if a["iep_goal_id"] == goal["id"]]
    assert links and links[0]["status"] == "confirmed"
    assert data["record"]["ilaw_entry_id"] == data["entry"]["id"]
    assert data["record"]["iep_goal_id"] == goal["id"] and data["record"]["value"] == 60
    actions = [a for (a,) in db_session.execute(select(AuditLog.action).where(AuditLog.learner_id == learner["id"]))]
    assert {"ilaw.create", "progress.create"} <= set(actions)


def test_quick_log_saves_nothing_when_the_value_is_wrong(client, coord_headers, active, db_session):
    learner, iep = active(code="QL-2")
    goal = _percent_goal(iep)
    before = db_session.scalar(select(func.count(IlawEntry.id)))
    r = client.post(f"/api/learners/{learner['id']}/quick-log", headers=coord_headers, json={
        "activity_date": IN_PERIOD, "title": "Too high", "description": "A value above 100%.",
        "iep_goal_id": goal["id"], "value": 150})
    assert r.status_code == 422
    assert db_session.scalar(select(func.count(IlawEntry.id))) == before
    assert db_session.scalar(select(func.count(ProgressRecord.id)).where(ProgressRecord.learner_id == learner["id"])) == 0


def test_quick_log_permissions(client, coord_headers, active, make_user, login):
    learner, iep = active(code="QL-3")
    body = {"activity_date": IN_PERIOD, "title": "X", "description": "Y", "iep_goal_id": iep["goals"][0]["id"],
            "value": 1}
    assert client.post(f"/api/learners/{learner['id']}/quick-log", headers=login(make_user(Role.TEACHER)),
                       json=body).status_code == 404
    assert client.post(f"/api/learners/{learner['id']}/quick-log", headers=login(make_user(Role.SCHOOL_HEAD)),
                       json=body).status_code == 403


def test_worker_auto_extraction_is_skipped_when_a_draft_exists(client, coord_headers, storage, db_session, monkeypatch):
    """Re-reading a report must not stack a second draft on top of the person's open one."""
    learner = new_learner(client, coord_headers, "AUTOX-2")
    aid = add_report(client, coord_headers, learner["id"], storage, db_session)
    client.post(f"/api/assessments/{aid}/extractions", headers=coord_headers)
    monkeypatch.setattr(get_settings(), "auto_extract_after_reading", True)
    client.post(f"/api/assessments/{aid}/process", headers=coord_headers)  # read again
    process_one(sessionmaker(bind=db_session.get_bind(), autoflush=False), storage, NoOcr())
    db_session.expire_all()
    assert db_session.scalar(select(func.count(ExtractionVersion.id))) == 1
