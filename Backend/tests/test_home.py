"""Stage 16: to-do homes, the 5-step learner journey and automatic reading after upload."""

from datetime import UTC, date, datetime, timedelta

import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import sessionmaker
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
from app.models.ocr import OcrJob
from app.models.school_year import SchoolYear
from app.models.user import Role, UserStatus
from app.scripts.make_ocr_samples import FORMAL_REPORT_PAGES, text_layer_pdf
from app.services import home_service, journey_service
from app.workers.ocr_worker import process_one

# Test learners are in school year 2025-2026; pin "today" inside that IEP period.
TODAY = date(2026, 3, 4)  # a Wednesday


@pytest.fixture
def pinned_today(monkeypatch):
    monkeypatch.setattr(journey_service, "_today", lambda: TODAY)
    monkeypatch.setattr(home_service, "_today", lambda: TODAY)


class NoOcr:
    def recognize(self, image):  # pragma: no cover - text-layer PDFs never reach OCR
        raise AssertionError("OCR should not run")


def new_learner(client, headers, code):
    r = client.post("/api/learners", headers=headers, json={
        "learner_code": code, "first_name": "Sample", "last_name": code.replace("-", ""), "birth_date": "2016-05-10",
        "sex": "female", "grade_level": "3", "section": "Rosal", "school_year": "2025-2026"})
    assert r.status_code == 201, r.text
    return r.json()


def add_report(client, headers, learner_id, storage, db_session, *, read=True):
    aid = client.post("/api/assessments", headers=headers, json={
        "learner_id": learner_id, "assessment_type": "formal", "assessment_date": "2025-07-15",
        "assessor": "Psychologist"}).json()["id"]
    r = client.post(f"/api/assessments/{aid}/document", headers=headers,
                    files={"file": ("report.pdf", text_layer_pdf(FORMAL_REPORT_PAGES), "application/pdf")})
    assert r.status_code == 200, r.text
    client.post(f"/api/assessments/{aid}/process", headers=headers)
    if read:
        process_one(sessionmaker(bind=db_session.get_bind(), autoflush=False), storage, NoOcr())
        db_session.expire_all()
    return aid


def journey(client, headers, learner_id):
    r = client.get(f"/api/learners/{learner_id}/journey", headers=headers)
    assert r.status_code == 200, r.text
    data = r.json()
    return {s["key"]: s["state"] for s in data["steps"]}, data["current"]


def home(client, headers):
    r = client.get("/api/home", headers=headers)
    assert r.status_code == 200, r.text
    return {c["key"]: c for c in r.json()["cards"]}


# --- Automatic reading after upload -------------------------------------------------------------


def test_upload_starts_reading_automatically(client, coord_headers, storage, db_session, monkeypatch):
    monkeypatch.setattr(get_settings(), "auto_process_uploads", True)
    learner = new_learner(client, coord_headers, "AUTO-1")
    aid = client.post("/api/assessments", headers=coord_headers, json={
        "learner_id": learner["id"], "assessment_type": "formal", "assessment_date": "2025-07-15",
        "assessor": "Psychologist"}).json()["id"]
    r = client.post(f"/api/assessments/{aid}/document", headers=coord_headers,
                    files={"file": ("report.pdf", text_layer_pdf(FORMAL_REPORT_PAGES), "application/pdf")})
    assert r.status_code == 200
    assert r.json()["processing_status"] == "processing"
    assert db_session.scalar(select(func.count(OcrJob.id))) == 1
    # An explicit "process" afterwards changes nothing (idempotent).
    assert client.post(f"/api/assessments/{aid}/process", headers=coord_headers).status_code == 202
    assert db_session.scalar(select(func.count(OcrJob.id))) == 1
    row = db_session.scalar(select(AuditLog).where(AuditLog.action == "ocr.process"))
    assert row.details == {"automatic": True}


# --- Journey --------------------------------------------------------------------------------------


def test_journey_follows_the_learner_through_the_steps(client, coord_headers, storage, db_session, bank,
                                                      learner_with_needs, embedder):
    learner = new_learner(client, coord_headers, "JRN-1")
    steps, current = journey(client, coord_headers, learner["id"])
    assert steps == {"report": "not_started", "findings": "not_started", "goals": "not_started",
                     "iep": "not_started", "tracking": "not_started"}
    assert current == "report"

    add_report(client, coord_headers, learner["id"], storage, db_session, read=False)
    assert journey(client, coord_headers, learner["id"])[0]["report"] == "in_progress"  # Reading...
    process_one(sessionmaker(bind=db_session.get_bind(), autoflush=False), storage, NoOcr())
    db_session.expire_all()
    steps, current = journey(client, coord_headers, learner["id"])
    assert (steps["report"], steps["findings"], current) == ("done", "needs_check", "findings")

    # A learner with approved findings: goals next, then chosen.
    other = learner_with_needs(code="JRN-2")
    steps, current = journey(client, coord_headers, other["id"])
    assert (steps["findings"], steps["goals"], current) == ("done", "in_progress", "goals")
    run = client.post(f"/api/learners/{other['id']}/matching-runs", headers=coord_headers, json={"min_score": 0}).json()
    assert journey(client, coord_headers, other["id"])[0]["goals"] == "needs_check"
    rec = run["needs"][0]["suggestions"][0]
    client.post(f"/api/recommendations/{rec['id']}/accept", headers=coord_headers, json={})
    steps, current = journey(client, coord_headers, other["id"])
    assert (steps["goals"], current) == ("done", "iep")


def test_journey_iep_and_tracking(client, coord_headers, active, pinned_today):
    learner, iep = active(code="JRN-3")
    steps, current = journey(client, coord_headers, learner["id"])
    assert (steps["iep"], steps["tracking"], current) == ("done", "needs_check", "tracking")
    goal = iep["goals"][0]
    r = client.post(f"/api/learners/{learner['id']}/progress", headers=coord_headers, json={
        "evidence_type": "probe", "iep_goal_id": goal["id"], "value": 40, "recorded_on": TODAY.isoformat()})
    assert r.status_code == 201, r.text
    steps, current = journey(client, coord_headers, learner["id"])
    assert steps == {"report": "done", "findings": "done", "goals": "done", "iep": "done", "tracking": "done"}
    assert current is None


def next_action(client, headers, learner_id):
    r = client.get(f"/api/learners/{learner_id}/journey", headers=headers)
    assert r.status_code == 200, r.text
    return r.json()["next_action"]


def test_journey_next_action_depends_on_the_role(client, coord_headers, make_user, login, active, pinned_today):
    """The learner page's button: the signed-in user's own next step, or nothing (D-009)."""
    teacher = make_user(Role.TEACHER)
    as_teacher = login(teacher)
    as_head = login(make_user(Role.SCHOOL_HEAD))

    # Step 1, Report: only the SNED Coordinator adds reports.
    learner = new_learner(client, coord_headers, "JRN-5")
    client.post(f"/api/learners/{learner['id']}/assignments", headers=coord_headers, json={"user_id": teacher.id})
    assert next_action(client, coord_headers, learner["id"]) == {
        "key": "add_report", "to": f"/learners/{learner['id']}/reports/new"}
    assert next_action(client, as_teacher, learner["id"]) is None
    assert next_action(client, as_head, learner["id"]) is None

    # Step 5, Tracking with nothing logged lately: the Teacher logs the week.
    tracked, _ = active(code="JRN-6")
    client.post(f"/api/learners/{tracked['id']}/assignments", headers=coord_headers, json={"user_id": teacher.id})
    assert next_action(client, as_teacher, tracked["id"]) == {"key": "log_week", "to": f"/learners/{tracked['id']}/log"}
    assert next_action(client, coord_headers, tracked["id"]) is None
    assert next_action(client, as_head, tracked["id"]) is None


def test_journey_respects_teacher_visibility(client, coord_headers, make_user, login):
    learner = new_learner(client, coord_headers, "JRN-4")
    stranger = login(make_user(Role.TEACHER))
    assert client.get(f"/api/learners/{learner['id']}/journey", headers=stranger).status_code == 404
    admin = login(make_user(Role.SYSTEM_ADMIN))
    assert client.get(f"/api/learners/{learner['id']}/journey", headers=admin).status_code == 403


# --- Homes -------------------------------------------------------------------------------------------


def test_coordinator_home(client, coord_headers, storage, db_session, bank, learner_with_needs, embedder, prepared):
    read = new_learner(client, coord_headers, "HOME-1")
    add_report(client, coord_headers, read["id"], storage, db_session)
    approved = learner_with_needs(code="HOME-2")
    drafting, _, _ = prepared(code="HOME-3")
    iep = create(client, coord_headers, drafting["id"])["iep"]

    cards = home(client, coord_headers)
    assert read["id"] in [i["learner_id"] for i in cards["reports_to_check"]["items"]]
    assert cards["reports_to_check"]["items"][0]["to"].endswith("/check")
    assert approved["id"] in [i["learner_id"] for i in cards["goals_to_choose"]["items"]]
    assert drafting["id"] not in [i["learner_id"] for i in cards["goals_to_choose"]["items"]]  # already chose
    assert cards["iep_drafts"]["items"][0]["to"] == f"/learners/{drafting['id']}/ieps/{iep['id']}"
    assert "reports_reading" not in cards
    # Urgency order: alerts, then checks, then information.
    order = [c["tone"] for c in client.get("/api/home", headers=coord_headers).json()["cards"]]
    assert order == sorted(order, key=["alert", "check", "reading", "info", "done"].index)


def test_coordinator_coming_up(client, coord_headers, active, db_session, monkeypatch, make_user, login):
    learner, iep = active(code="SOON-1")
    review = date.fromisoformat(iep["annual_review_date"])
    last_check = max(date.fromisoformat(d) for g in iep["goals"] for d in g["review_dates"])
    today = review - timedelta(days=10)
    assert review < last_check <= today + timedelta(days=30), "the IEP dates no longer fit this test"
    monkeypatch.setattr(home_service, "_today", lambda: today)
    db_session.add(SchoolYear(name=iep["school_year"], start_date=date(2025, 6, 16),
                              end_date=review + timedelta(days=5), is_current=True, created_by=make_user(Role.SYSTEM_ADMIN).id))
    db_session.commit()

    coming = client.get("/api/home", headers=coord_headers).json()["coming_up"]
    assert [(c["date"], c["kind"], c["label"], c["count"]) for c in coming] == [
        (review.isoformat(), "annual_review", learner["full_name"], 1),
        ((review + timedelta(days=5)).isoformat(), "year_end", iep["school_year"], 1),
        (last_check.isoformat(), "goal_review", learner["full_name"], len(iep["goals"])),
    ]
    assert coming[0]["to"] == f"/learners/{learner['id']}/ieps/{iep['id']}"
    assert coming[2]["to"] == f"/learners/{learner['id']}?tab=progress"
    assert coming[1]["to"] is None and coming[1]["learner_id"] is None

    # At most COMING_UP_MAX items, soonest first; nothing past 30 days.
    monkeypatch.setattr(home_service, "COMING_UP_MAX", 2)
    assert [c["kind"] for c in client.get("/api/home", headers=coord_headers).json()["coming_up"]] == [
        "annual_review", "year_end"]
    monkeypatch.setattr(home_service, "_today", lambda: last_check + timedelta(days=1))
    assert client.get("/api/home", headers=coord_headers).json()["coming_up"] == []
    # Only the Coordinator's home has it.
    assert client.get("/api/home", headers=login(make_user(Role.SCHOOL_HEAD))).json()["coming_up"] is None


def test_teacher_home_shows_only_assigned_learners(client, coord_headers, active, make_user, login, pinned_today):
    teacher = make_user(Role.TEACHER)
    headers = login(teacher)
    mine, _ = active(code="TCH-1")
    theirs, _ = active(code="TCH-2")
    client.post(f"/api/learners/{mine['id']}/assignments", headers=coord_headers, json={"user_id": teacher.id})

    cards = client.get("/api/home", headers=headers).json()["cards"]
    learner_ids = [i["learner_id"] for c in cards for i in c["items"]]
    assert mine["id"] in learner_ids and theirs["id"] not in learner_ids
    assert [c["key"] for c in cards if c["items"][0]["learner_id"] == mine["id"]] == ["log_week"]

    r = log(client, headers, mine["id"], activity_date="2026-03-02")  # Monday of the pinned week
    assert r.status_code == 201, r.text
    keys = [c["key"] for c in client.get("/api/home", headers=headers).json()["cards"]]
    assert "logged_week" in keys and "log_week" not in keys


def test_school_head_home_is_read_only_overview(client, coord_headers, active, make_user, login):
    learner, iep = active(code="HEAD-1")
    cards = home(client, login(make_user(Role.SCHOOL_HEAD)))
    item = cards["recent_ieps"]["items"][0]
    assert item["to"] == f"/learners/{learner['id']}/ieps/{iep['id']}"
    assert (item["finalized_by_name"], item["goal_count"]) == (iep["finalized_by_name"], 3)  # active() has 3 goals
    assert item["finalized_by_name"] and datetime.fromisoformat(item["finalized_at"]) == datetime.fromisoformat(iep["finalized_at"])
    assert not any(k in cards for k in ("iep_drafts", "goals_to_choose", "reports_to_check"))


def test_admin_home(client, db_session, make_user, login):
    admin = make_user(Role.SYSTEM_ADMIN)
    headers = login(admin)
    make_user(Role.TEACHER, status=UserStatus.INACTIVE)
    teacher = make_user(Role.TEACHER)  # active, no assignment this school year, never signed in
    client.post("/api/auth/login", json={"email": "nobody@example.test", "password": "wrong-password-1"})
    cards = home(client, headers)
    # The inactive account is not waiting; the Admin has signed in; the active teacher never has.
    assert cards["accounts_waiting"]["count"] == 1
    assert cards["accounts_waiting"]["items"][0]["label"] == teacher.name
    assert cards["teachers_unassigned"]["count"] == 1
    assert cards["failed_signins"]["count"] == 1 and "unusual_signins" not in cards
    # Every link leads somewhere the Admin can open.
    links = [c["to"] for c in cards.values()] + [i["to"] for c in cards.values() for i in c["items"] if i["to"]]
    assert all(link.startswith("/admin/") for link in links)
    health = {i["label"]: i["sublabel"] for i in cards["system_health"]["items"]}
    assert health["database"] == "ok" and health["storage"] == get_settings().storage_backend
    # The Admin never gets learner cards.
    assert not any(c in cards for c in ("reports_to_check", "goals_behind", "log_week"))


def failed_signin(db_session, email, minutes_ago):
    db_session.add(AuditLog(actor_name="anonymous", action="auth.login_failed", category="auth",
                            summary="Failed sign-in", details={"email": email},
                            occurred_at=datetime.now(UTC) - timedelta(minutes=minutes_ago)))


def test_unusual_signins_are_five_failures_on_one_account_within_15_minutes(
        client, db_session, make_user, login):
    headers = login(make_user(Role.SYSTEM_ADMIN))
    for i in range(5):
        failed_signin(db_session, "quick@example.test", 100 + i * 3)  # 5 within 12 minutes
        failed_signin(db_session, "slow@example.test", 100 + i * 10)  # 5 within 40 minutes
        failed_signin(db_session, f"person{i}@example.test", 100)  # 5 people, once each
        failed_signin(db_session, "old@example.test", 60 * 30 + i)  # yesterday
    db_session.commit()
    card = home(client, headers)["unusual_signins"]
    assert card["tone"] == "alert" and card["count"] == 1
    assert [{k: i[k] for k in ("label", "sublabel", "to", "learner_id")} for i in card["items"]] == [
        {"label": "quick@example.test", "sublabel": "5", "to": None, "learner_id": None}]
    assert "failed_signins" not in home(client, headers)  # one card about sign-ins, not two


@pytest.mark.parametrize("role", [Role.SNED_COORDINATOR, Role.TEACHER, Role.SCHOOL_HEAD, Role.SYSTEM_ADMIN])
def test_every_role_gets_a_home(client, make_user, login, role):
    data = client.get("/api/home", headers=login(make_user(role))).json()
    assert data["role"] == role.value and data["school_year"]
