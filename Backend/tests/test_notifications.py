"""The bell: notifications made by events and by the worker's hourly check (missing features, phase 4)."""

from datetime import UTC, date, datetime, timedelta

import pytest
from sqlalchemy import delete, select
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

from app.models.learner import LearnerAssignment
from app.models.notification import Notification
from app.models.user import Role
from app.services import notification_service
from app.services.ocr_service import OcrError
from app.workers import ocr_worker

TODAY = date(2026, 3, 4)  # inside the test IEPs' period (school year 2025-2026)


def bell(client, headers, **params):
    r = client.get("/api/notifications", headers=headers, params=params)
    assert r.status_code == 200, r.text
    return r.json()


def kinds(client, headers):
    return [(n["kind"], n["learner_id"]) for n in bell(client, headers)["items"]]


def assign(client, headers, learner_id, teacher):
    r = client.post(f"/api/learners/{learner_id}/assignments", headers=headers, json={"user_id": teacher.id})
    assert r.status_code == 201, r.text


# --- Events ----------------------------------------------------------------------------------------


def test_the_uploader_hears_when_a_report_is_read(client, coord_headers, storage, db_session):
    learner = new_learner(client, coord_headers, "BELL-1")
    aid = add_report(client, coord_headers, learner["id"], storage, db_session)
    data = bell(client, coord_headers)
    assert data["unread"] == 1
    note = data["items"][0]
    assert (note["kind"], note["learner_id"], note["link"]) == (
        "report_ready", learner["id"], f"/learners/{learner['id']}/assessments/{aid}/check")
    assert note["learner_name"] == f"Sample {learner['last_name'][0]}."
    assert note["read_at"] is None


def test_the_uploader_hears_when_a_report_cannot_be_read(client, coord_headers, storage, db_session, monkeypatch):
    def broken(*args, **kwargs):
        raise OcrError("all_pages_failed", "No page of the document could be read.")

    monkeypatch.setattr(ocr_worker, "extract_pages", broken)
    learner = new_learner(client, coord_headers, "BELL-2")
    add_report(client, coord_headers, learner["id"], storage, db_session, read=False)
    ocr_worker.process_one(sessionmaker(bind=db_session.get_bind(), autoflush=False), storage, NoOcr())
    db_session.expire_all()
    note = bell(client, coord_headers)["items"][0]
    assert (note["kind"], note["link"]) == ("report_failed", f"/learners/{learner['id']}?tab=assessments")


def test_finalized_iep_tells_school_heads_and_the_learners_teachers(
        client, coord_headers, prepared, make_user, login, db_session):
    head, teacher, stranger = make_user(Role.SCHOOL_HEAD), make_user(Role.TEACHER), make_user(Role.TEACHER)
    learner, _, _ = prepared(code="BELL-3")
    iep = create(client, coord_headers, learner["id"])["iep"]
    assign(client, coord_headers, learner["id"], teacher)
    iep = complete(client, coord_headers, client.get(f"/api/ieps/{iep['id']}", headers=coord_headers).json())
    r = client.post(f"/api/ieps/{iep['id']}/finalize", headers=coord_headers)
    assert r.status_code == 200, r.text

    teacher_headers = login(teacher)
    for headers in (login(head), teacher_headers):
        note = bell(client, headers)["items"][0]
        assert (note["kind"], note["link"]) == ("iep_finalized", f"/learners/{learner['id']}/ieps/{iep['id']}")
    assert bell(client, login(stranger))["total"] == 0  # cannot open the learner
    assert bell(client, coord_headers)["total"] == 0  # finalized it

    # A teacher who is no longer assigned no longer sees it.
    db_session.execute(delete(LearnerAssignment).where(LearnerAssignment.user_id == teacher.id))
    db_session.commit()
    assert bell(client, teacher_headers) == {"items": [], "total": 0, "unread": 0}


# --- The hourly check ------------------------------------------------------------------------------


def test_goals_falling_behind_once_a_week(client, coord_headers, active, make_user, login, db_session):
    teacher = make_user(Role.TEACHER)
    learner, iep = active(code="BELL-4")
    assign(client, coord_headers, learner["id"], teacher)
    math = next(g for g in iep["goals"] if g["measurement_method"] == "percent_accuracy")
    for day, value in (("2026-02-10", 31), ("2026-02-17", 32), ("2026-02-24", 31)):  # flat, far below the aim line
        r = client.post(f"/api/learners/{learner['id']}/progress", headers=coord_headers,
                        json={"evidence_type": "probe", "iep_goal_id": math["id"], "value": value, "recorded_on": day})
        assert r.status_code == 201, r.text

    made = notification_service.hourly(db_session, today=TODAY)
    behind = made["goal_behind"]
    assert behind > 0
    coord_items = bell(client, coord_headers)["items"]
    assert {n["kind"] for n in coord_items} == {"goal_behind"}
    assert {n["link"] for n in coord_items} == {f"/learners/{learner['id']}?tab=progress"}
    assert {(n["details"]["goal"], n["details"]["status"]) for n in coord_items} >= {
        (iep["goals"].index(math) + 1, "below_aim")}
    assert [n["kind"] for n in bell(client, login(teacher))["items"]] == ["goal_behind"] * len(coord_items)
    # Running again in the same week adds nothing; the next week tells them again.
    assert notification_service.hourly(db_session, today=TODAY + timedelta(days=2))["goal_behind"] == 0
    assert notification_service.hourly(db_session, today=TODAY + timedelta(days=7))["goal_behind"] == behind


def test_annual_review_in_14_days_tells_the_coordinator(client, coord_headers, active, make_user, login, db_session):
    learner, iep = active(code="BELL-5")
    review = date.fromisoformat(iep["annual_review_date"])
    teacher = make_user(Role.TEACHER)
    assign(client, coord_headers, learner["id"], teacher)

    assert notification_service.hourly(db_session, today=review - timedelta(days=15))["review_due"] == 0
    assert notification_service.hourly(db_session, today=review - timedelta(days=14))["review_due"] == 1
    assert notification_service.hourly(db_session, today=review - timedelta(days=10))["review_due"] == 0  # once
    due = [n for n in bell(client, coord_headers)["items"] if n["kind"] == "review_due"]
    assert [(n["details"]["date"], n["link"]) for n in due] == [
        (review.isoformat(), f"/learners/{learner['id']}/ieps/{iep['id']}")]
    assert "review_due" not in [n["kind"] for n in bell(client, login(teacher))["items"]]


def test_accounts_never_used_after_7_days_tell_the_administrator(client, make_user, login, db_session):
    admin = make_user(Role.SYSTEM_ADMIN)
    headers = login(admin)
    unused = make_user(Role.TEACHER)
    now = datetime.now(UTC)
    assert notification_service.hourly(db_session, now=now + timedelta(days=6))["account_unused"] == 0
    assert notification_service.hourly(db_session, now=now + timedelta(days=8))["account_unused"] == 1
    assert notification_service.hourly(db_session, now=now + timedelta(days=9))["account_unused"] == 0
    note = bell(client, headers)["items"][0]
    assert (note["kind"], note["learner_id"], note["details"]["name"]) == ("account_unused", None, unused.name)
    assert note["link"].startswith("/admin/users?search=")


def test_old_notifications_are_deleted_after_90_days(client, coord_headers, coordinator, db_session):
    now = datetime.now(UTC)
    for days in (91, 89):
        db_session.add(Notification(user_id=coordinator.id, kind="account_unused", details={},
                                    created_at=now - timedelta(days=days)))
    db_session.commit()
    notification_service.hourly(db_session, now=now)
    assert bell(client, coord_headers)["total"] == 1


# --- Reading and marking -----------------------------------------------------------------------------


@pytest.fixture
def three(db_session, coordinator, make_user):
    other = make_user(Role.SNED_COORDINATOR)
    now = datetime.now(UTC)
    for user, minutes in ((coordinator, 30), (coordinator, 20), (coordinator, 10), (other, 5)):
        db_session.add(Notification(user_id=user.id, kind="account_unused", details={"name": f"{minutes}"},
                                    created_at=now - timedelta(minutes=minutes)))
    db_session.commit()
    return other


def test_list_is_newest_first_and_paged(client, coord_headers, three):
    data = bell(client, coord_headers)
    assert [n["details"]["name"] for n in data["items"]] == ["10", "20", "30"]
    assert (data["total"], data["unread"]) == (3, 3)
    page = bell(client, coord_headers, offset=1, limit=1)
    assert [n["details"]["name"] for n in page["items"]] == ["20"] and page["total"] == 3
    assert client.get("/api/notifications?limit=51", headers=coord_headers).status_code == 422


def test_mark_some_or_all_as_read_only_for_myself(client, coord_headers, three, login, db_session):
    ids = [n["id"] for n in bell(client, coord_headers)["items"]]
    theirs = db_session.scalar(select(Notification.id).where(Notification.user_id == three.id))
    r = client.post("/api/notifications/read", headers=coord_headers, json={"ids": [ids[0], theirs]})
    assert r.status_code == 200 and r.json() == {"unread": 2}
    assert bell(client, coord_headers)["items"][0]["read_at"] is not None
    assert bell(client, login(three))["unread"] == 1  # someone else's stays unread
    r = client.post("/api/notifications/read", headers=coord_headers, json={"all": True})
    assert r.json() == {"unread": 0}
    for body in ({}, {"ids": [1], "all": True}):
        assert client.post("/api/notifications/read", headers=coord_headers, json=body).status_code == 422
    assert client.get("/api/notifications").status_code == 401


def test_worker_check_never_stops_the_worker(db_session, monkeypatch, caplog):
    factory = sessionmaker(bind=db_session.get_bind(), autoflush=False)
    ocr_worker.check_notifications(factory)  # nothing to tell: runs and returns

    def broken(db):
        raise RuntimeError("database went away")

    monkeypatch.setattr(notification_service, "hourly", broken)
    ocr_worker.check_notifications(factory)
    assert "Notification check failed" in caplog.text
