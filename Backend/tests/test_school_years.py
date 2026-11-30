"""Stage 16 Phase 3: school-year set-up, the rollover wizard, system health. Synthetic data only."""

from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import func, select

from app.core.config import get_settings
from app.models.audit import AuditLog
from app.models.goal import Goal
from app.models.iep import Iep
from app.models.learner import Learner, LearnerAssignment
from app.models.ocr import OcrJob
from app.models.user import Role
from app.services import school_year_service


@pytest.fixture
def staff(make_user, login):
    def make(role):
        user = make_user(role)
        return user, login(user)
    return {"admin": make(Role.SYSTEM_ADMIN), "coord": make(Role.SNED_COORDINATOR),
            "teacher": make(Role.TEACHER), "head": make(Role.SCHOOL_HEAD)}


def year(client, headers, name, start, end, current=False):
    r = client.post("/api/school-years", headers=headers, json={"name": name, "start_date": start, "end_date": end})
    assert r.status_code == 201, r.text
    if current:
        assert client.post(f"/api/school-years/{r.json()['id']}/make-current", headers=headers).status_code == 200
    return r.json()


def learner(client, headers, code, grade, school_year="2025-2026"):
    r = client.post("/api/learners", headers=headers, json={
        "learner_code": code, "first_name": "Sample", "last_name": code.replace("-", ""), "birth_date": "2015-01-01",
        "sex": "male", "grade_level": grade, "section": "Rosal", "school_year": school_year})
    assert r.status_code == 201, r.text
    return r.json()


def test_set_up_school_years(client, staff):
    _, admin = staff["admin"]
    listing = client.get("/api/school-years", headers=staff["teacher"][1]).json()
    assert listing["items"] == [] and listing["is_set_up"] is False and listing["current"]  # guessed

    for body, field in (({"name": "2026-2028", "start_date": "2026-06-01", "end_date": "2027-05-31"}, "name"),
                        ({"name": "2026-2027", "start_date": "2027-06-01", "end_date": "2026-05-31"}, "end_date"),
                        ({"name": "2026-2027", "start_date": "2025-06-01", "end_date": "2027-05-31"}, "start_date")):
        r = client.post("/api/school-years", headers=admin, json=body)
        assert r.status_code == 422 and r.json()["error"]["details"][0]["field"] == field

    y1 = year(client, admin, "2025-2026", "2025-06-01", "2026-05-31", current=True)
    y2 = year(client, admin, "2026-2027", "2026-06-02", "2027-05-28")
    assert client.post("/api/school-years", headers=admin, json={
        "name": "2026-2027", "start_date": "2026-06-01", "end_date": "2027-05-31"}).status_code == 409
    client.post(f"/api/school-years/{y2['id']}/make-current", headers=admin)
    listing = client.get("/api/school-years", headers=admin).json()
    assert listing["current"] == "2026-2027" and listing["is_set_up"] is True
    assert [y["is_current"] for y in listing["items"]] == [True, False]  # newest first, one current
    r = client.patch(f"/api/school-years/{y1['id']}", headers=admin, json={"end_date": "2026-05-29"})
    assert r.status_code == 200 and r.json()["end_date"] == "2026-05-29"

    for role in ("coord", "teacher", "head"):
        assert client.post("/api/school-years", headers=staff[role][1], json={
            "name": "2027-2028", "start_date": "2027-06-01", "end_date": "2028-05-31"}).status_code == 403
    # Analytics now defaults to the set-up current year.
    assert client.get("/api/analytics/filters", headers=staff["coord"][1]).json()["current_school_year"] == "2026-2027"


def test_next_grade():
    assert school_year_service.next_grade("K") == "1"
    assert school_year_service.next_grade("6") == "7"
    assert school_year_service.next_grade("11") == "12"
    assert school_year_service.next_grade("12") is None
    assert school_year_service.next_grade("NG") == "NG"


def test_rollover_preview_and_run(client, db_session, staff):
    admin_user, admin = staff["admin"]
    coord_user, coord = staff["coord"]
    teacher, t_headers = staff["teacher"]
    year(client, admin, "2025-2026", "2025-06-01", "2026-05-31", current=True)
    nxt = year(client, admin, "2026-2027", "2026-06-01", "2027-05-31")
    k = learner(client, coord, "ROLL-K", "K")
    g3 = learner(client, coord, "ROLL-3", "3")
    g12 = learner(client, coord, "ROLL-12", "12")
    ng = learner(client, coord, "ROLL-NG", "NG")
    stay = learner(client, coord, "ROLL-STAY", "5")
    client.post(f"/api/learners/{g3['id']}/assignments", headers=coord, json={"user_id": teacher.id})
    # A record from last year that must stay untouched.
    db_session.add(Iep(learner_id=g3["id"], school_year="2025-2026", version_number=1, status="finalized",
                       created_by=coord_user.id))
    db_session.commit()

    preview = client.get(f"/api/school-years/{nxt['id']}/rollover", headers=coord)
    assert preview.status_code == 200, preview.text
    data = preview.json()
    assert (data["from_year"], data["to_year"]) == ("2025-2026", "2026-2027")
    proposed = {r["learner_code"]: r["proposed_grade"] for r in data["learners"]}
    assert proposed == {"ROLL-K": "1", "ROLL-3": "4", "ROLL-12": None, "ROLL-NG": "NG", "ROLL-STAY": "6"}
    assert next(r for r in data["learners"] if r["learner_code"] == "ROLL-3")["teachers"] == [teacher.name]

    for role in ("teacher", "head"):
        assert client.post(f"/api/school-years/{nxt['id']}/rollover", headers=staff[role][1],
                           json={"items": []}).status_code == 403

    r = client.post(f"/api/school-years/{nxt['id']}/rollover", headers=coord, json={"copy_assignments": True, "items": [
        {"learner_id": k["id"]}, {"learner_id": g3["id"], "new_grade": "3"},  # repeats grade 3
        {"learner_id": g12["id"], "graduate": True}, {"learner_id": ng["id"]},
        {"learner_id": stay["id"], "include": False}]})
    assert r.status_code == 200, r.text
    assert r.json() == {"from_year": "2025-2026", "to_year": "2026-2027", "moved": 3, "graduated": 1, "skipped": 1,
                        "assignments_copied": 1}
    db_session.expire_all()
    rows = {lr.learner_code: lr for lr in db_session.scalars(select(Learner))}
    assert (rows["ROLL-K"].school_year, rows["ROLL-K"].grade_level) == ("2026-2027", "1")
    assert (rows["ROLL-3"].school_year, rows["ROLL-3"].grade_level) == ("2026-2027", "3")
    assert rows["ROLL-12"].status == "graduated" and rows["ROLL-12"].school_year == "2025-2026"
    assert rows["ROLL-STAY"].school_year == "2025-2026"
    assert db_session.scalar(select(Iep.school_year).where(Iep.learner_id == g3["id"])) == "2025-2026"
    assert client.get("/api/school-years", headers=coord).json()["current"] == "2026-2027"
    # The assigned Teacher still sees the learner in the new year.
    assert client.get(f"/api/learners/{g3['id']}", headers=t_headers).status_code == 200
    assert db_session.scalar(select(func.count(LearnerAssignment.id)).where(
        LearnerAssignment.school_year == "2026-2027")) == 1
    audit_actions = [a for (a,) in db_session.execute(select(AuditLog.action))]
    assert audit_actions.count("learner.rollover") == 4 and "school_year.rollover" in audit_actions

    # Rolling into the current year is refused.
    again = client.get(f"/api/school-years/{nxt['id']}/rollover", headers=coord)
    assert again.status_code == 409


def test_home_cards_for_school_year(client, staff):
    _, admin = staff["admin"]
    _, coord = staff["coord"]
    keys = lambda h: {c["key"] for c in client.get("/api/home", headers=h).json()["cards"]}  # noqa: E731
    assert "school_year_setup" in keys(admin)
    learner(client, coord, "HOMEY-1", "2")
    year(client, admin, "2099-2100", "2099-06-01", "2100-05-31", current=True)
    assert "school_year_setup" not in keys(admin)
    assert "learners_not_moved" in keys(coord)  # learner is still in 2025-2026


def test_system_health(client, db_session, staff):
    _, admin = staff["admin"]
    for role in ("coord", "teacher", "head"):
        assert client.get("/api/admin/health", headers=staff[role][1]).status_code == 403
    data = client.get("/api/admin/health", headers=admin).json()
    checks = {c["key"]: c for c in data["checks"]}
    assert set(checks) == {"database", "reading", "storage", "worker", "goals", "ai", "school_year", "signins"}
    assert checks["database"]["status"] == "ok"
    assert checks["worker"]["detail"] == "idle"
    assert checks["school_year"]["detail"] == "not_set"
    assert checks["goals"]["detail"] == "no_goals"
    # The starter bank is loaded as drafts: not "empty", waiting for the Coordinator.
    db_session.add(Goal(code="HL-DRAFT-1"))
    db_session.commit()
    goals = {c["key"]: c for c in client.get("/api/admin/health", headers=admin).json()["checks"]}["goals"]
    assert (goals["detail"], goals["facts"]["drafts"]) == ("drafts_only", 1)
    # A report waiting 10 minutes means the background worker is not running.
    db_session.add(OcrJob(assessment_id=1, document_id=1, status="queued", requested_by=staff["admin"][0].id,
                          queued_at=datetime.now(UTC) - timedelta(minutes=10)))
    db_session.commit()
    checks = {c["key"]: c for c in client.get("/api/admin/health", headers=admin).json()["checks"]}
    assert (checks["worker"]["status"], checks["worker"]["detail"]) == ("error", "stalled")
    assert checks["worker"]["facts"]["waiting"] == 1
    settings = get_settings()
    for secret in (settings.jwt_secret_key, settings.supabase_service_role_key, settings.openai_api_key):
        if secret:
            assert secret not in str(data)
