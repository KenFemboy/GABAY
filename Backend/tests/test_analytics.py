"""Stage 13: analytics - numbers vs hand-written SQL, role filters, filters, drill-down, empty states."""

from datetime import date

import pytest

from app.models.iep import Iep, IepGoal
from app.models.ilaw import IlawAlignment, IlawEntry
from app.models.learner import Learner, LearnerAssignment
from app.models.progress import ProgressRecord
from app.models.user import Role
from app.scripts.analytics_check import run_checks
from app.services import analytics_service, progress_service
from app.services.analytics_service import Filters

TODAY = date(2026, 3, 1)
SY = "2025-2026"


class FrozenDate(date):
    @classmethod
    def today(cls):
        return TODAY


@pytest.fixture(autouse=True)
def frozen(monkeypatch):
    monkeypatch.setattr(progress_service, "date", FrozenDate)
    monkeypatch.setattr(analytics_service, "_today", lambda: TODAY)


@pytest.fixture
def coordinator(make_user):
    return make_user(Role.SNED_COORDINATOR)


@pytest.fixture
def world(db_session, coordinator, make_user):
    """Synthetic school:
    L1 grade 3 Rosal  - finalized IEP (2 goals: one below aim, one met), review due in 10 days
    L2 grade 3 Narra  - finalized IEP (1 goal, no data), review in 90 days
    L3 grade 4 Rosal  - draft IEP only
    L4 grade 4 Rosal  - no IEP
    L5 grade 3 Rosal  - INACTIVE (excluded)
    L6 grade 3 Rosal  - other school year (excluded)
    """
    db = db_session

    def learner(code, grade, section, status="active", year=SY):
        l = Learner(learner_code=code, first_name="Sample", last_name=code, birth_date=date(2016, 1, 1), sex="female",
                    grade_level=grade, section=section, school_year=year, status=status)
        db.add(l)
        db.flush()
        return l

    l1, l2, l3, l4 = learner("A1", "3", "Rosal"), learner("A2", "3", "Narra"), learner("A3", "4", "Rosal"), learner("A4", "4", "Rosal")
    learner("A5", "3", "Rosal", status="inactive")
    learner("A6", "3", "Rosal", year="2024-2025")

    def iep(l, status, review):
        i = Iep(learner_id=l.id, school_year=SY, version_number=1, status=status, start_date=date(2025, 6, 1),
                end_date=date(2026, 5, 31), annual_review_date=review, team_members=[], created_by=coordinator.id)
        db.add(i)
        db.flush()
        return i

    i1 = iep(l1, "finalized", date(2026, 3, 11))
    i2 = iep(l2, "finalized", date(2026, 5, 30))
    iep(l3, "draft", date(2026, 5, 17))

    def goal(i, pos, domain, baseline, target):
        g = IepGoal(iep_id=i.id, position=pos, source="custom", domain=domain, statement=f"Goal {pos} statement text",
                    measurement_method="percent_accuracy", baseline_value=baseline, target_value=target,
                    target_unit="percent", start_date=date(2025, 6, 1), target_date=date(2026, 5, 31), review_dates=[])
        db.add(g)
        db.flush()
        return g

    g_below = goal(i1, 0, "mathematics", 30, 80)
    g_met = goal(i1, 1, "reading", 30, 80)
    goal(i2, 0, "mathematics", 20, 70)

    def record(l, i, g, day, value, kind="probe"):
        db.add(ProgressRecord(learner_id=l.id, iep_id=i.id, iep_goal_id=g.id if g else None, evidence_type=kind,
                              value=value, unit="percent" if g else None, recorded_on=day, created_by=coordinator.id,
                              note=None if g else "Observed"))

    for day, v in ((date(2026, 2, 10), 35), (date(2026, 2, 17), 36), (date(2026, 2, 24), 34)):
        record(l1, i1, g_below, day, v)
    record(l1, i1, g_met, date(2026, 2, 20), 85)
    record(l2, i2, None, date(2025, 9, 5), None, kind="observation")

    def entry(l, i, day, title, linked_goal=None):
        e = IlawEntry(learner_id=l.id, iep_id=i.id, activity_date=day, title=title, title_key=title.lower(),
                      description="Activity", created_by=coordinator.id)
        db.add(e)
        db.flush()
        if linked_goal is not None:
            db.add(IlawAlignment(entry_id=e.id, iep_goal_id=linked_goal.id, source="manual", status="confirmed"))
        return e

    entry(l1, i1, date(2025, 9, 10), "Counting", g_below)
    entry(l1, i1, date(2025, 9, 20), "Reading game")
    entry(l2, i2, date(2026, 1, 15), "Sorting")
    db.commit()

    teacher = make_user(Role.TEACHER)
    db.add(LearnerAssignment(learner_id=l2.id, user_id=teacher.id, school_year=SY))
    db.commit()
    return {"l1": l1, "l2": l2, "l3": l3, "l4": l4, "teacher": teacher}


def overview(client, headers, **params):
    response = client.get("/api/analytics/overview", headers=headers, params={"school_year": SY, **params})
    assert response.status_code == 200, response.text
    return response.json()


# --- Numbers ------------------------------------------------------------------------------


def test_overview_numbers(client, login, coordinator, world):
    data = overview(client, login(coordinator))
    c, g = data["caseload"], data["goals"]
    assert c["active_learners"] == 4
    assert c["learners_by_grade"] == [{"grade": "3", "count": 2}, {"grade": "4", "count": 2}]
    assert (c["iep_finalized"], c["iep_draft_only"], c["iep_none"]) == (2, 1, 1)
    assert c["iep_coverage_pct"] == 50.0 and c["reviews_due_30d"] == 1
    assert g["goals_total"] == 3 and g["goals_below_aim"] == 1
    assert g["goals_by_status"]["met"] == 1 and g["goals_by_status"]["no_data"] == 1
    assert g["on_track_or_met_pct"] == 50.0  # met / (met + below_aim)
    domains = {d["domain"]: d["total"] for d in g["goals_by_domain_status"]}
    assert domains == {"mathematics": 2, "reading": 1}
    assert sum(d["total"] for d in g["goals_by_domain_status"]) == g["goals_total"]


def test_activity_numbers(client, login, coordinator, world):
    data = client.get("/api/analytics/activity", headers=login(coordinator), params={"school_year": SY}).json()
    assert data["months"][0] == "2025-06" and data["months"][-1] == "2026-05" and len(data["months"]) == 12
    months = dict(zip(data["months"], data["ilaw_per_month"], strict=True))
    assert months["2025-09"] == 2 and months["2026-01"] == 1 and months["2025-10"] == 0
    progress = dict(zip(data["months"], data["progress_per_month"], strict=True))
    assert progress["2026-02"] == 4 and progress["2025-09"] == 1
    assert (data["ilaw_total"], data["ilaw_linked"], data["ilaw_linked_pct"]) == (3, 1, 33.3)

    narrow = client.get("/api/analytics/activity", headers=login(coordinator),
                        params={"school_year": SY, "from": "2025-09-01", "to": "2025-09-30"}).json()
    assert narrow["months"] == ["2025-09"] and narrow["ilaw_per_month"] == [2]


@pytest.mark.parametrize("filters", [{}, {"grade": "3"}, {"section": "rosal"}, {"grade": "4", "section": "Rosal"}])
def test_numbers_match_hand_written_sql(db_session, coordinator, world, filters):
    checks = run_checks(db_session, coordinator, Filters(SY, filters.get("grade"), filters.get("section")), TODAY)
    failed = [(c.metric, c.sql_value, c.app_value) for c in checks if not c.ok]
    assert not failed, failed


def test_goal_status_counts_match_progress_rules(db_session, coordinator, world):
    rows = analytics_service.goal_rows(db_session, coordinator, Filters(SY), TODAY)
    for r in rows:
        assert r.status == progress_service.goal_progress(db_session, r.goal, r.number, TODAY).status.status
    assert sorted(r.status for r in rows) == ["below_aim", "met", "no_data"]


# --- Filters -------------------------------------------------------------------------------


def test_filters(client, login, coordinator, world):
    h = login(coordinator)
    assert overview(client, h, grade="3")["caseload"]["active_learners"] == 2
    assert overview(client, h, section="ROSAL")["caseload"]["active_learners"] == 3
    assert overview(client, h, school_year="2024-2025")["caseload"]["active_learners"] == 1
    opts = client.get("/api/analytics/filters", headers=h).json()
    assert opts["school_years"] == ["2025-2026", "2024-2025"] and opts["grades"] == ["3", "4"]
    assert opts["sections"] == ["Narra", "Rosal"]
    for bad in ({"school_year": "2025"}, {"school_year": "2025-2027"}, {"grade": "13"}):
        assert client.get("/api/analytics/overview", headers=h, params=bad).status_code == 422
    assert client.get("/api/analytics/activity", headers=h, params={"from": "2026-02-01", "to": "2026-01-01"}).status_code == 422
    assert client.get("/api/analytics/activity", headers=h, params={"from": "2020-01-01", "to": "2026-01-01"}).status_code == 422


# --- Role filters ---------------------------------------------------------------------------


def test_role_filters(client, login, coordinator, make_user, world):
    head = overview(client, login(make_user(Role.SCHOOL_HEAD)))
    assert head["caseload"]["active_learners"] == 4

    teacher = overview(client, login(world["teacher"]))  # assigned to L2 only
    assert teacher["caseload"]["active_learners"] == 1 and teacher["caseload"]["iep_finalized"] == 1
    assert teacher["goals"]["goals_total"] == 1
    act = client.get("/api/analytics/activity", headers=login(world["teacher"]), params={"school_year": SY}).json()
    assert act["ilaw_total"] == 1 and act["progress_total"] == 1

    lonely = overview(client, login(make_user(Role.TEACHER)))
    assert lonely["caseload"]["active_learners"] == 0 and lonely["caseload"]["iep_coverage_pct"] is None

    assert client.get("/api/analytics/overview", headers=login(make_user(Role.SYSTEM_ADMIN))).status_code == 403
    assert client.get("/api/analytics/overview").status_code == 401


# --- Drill-down -------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("metric", "value", "expected"),
    [
        ("active_learners", None, 4), ("grade", "3", 2), ("iep_finalized", None, 2), ("iep_draft_only", None, 1),
        ("iep_none", None, 1), ("reviews_due_30d", None, 1), ("goals_total", None, 3),
        ("goal_status", "below_aim", 1), ("goal_status", "met", 1), ("goal_status", "on_track", 0),
        ("domain", "mathematics", 2), ("domain", "mathematics:below_aim", 1), ("domain", "mathematics:met,on_track", 0),
        ("domain", "reading:met,on_track", 1),
    ],
)
def test_drilldown_totals_match_metrics(client, login, coordinator, world, metric, value, expected):
    params = {"school_year": SY, "metric": metric}
    if value:
        params["value"] = value
    data = client.get("/api/analytics/drilldown", headers=login(coordinator), params=params).json()
    assert data["total"] == expected
    assert data["kind"] == ("goals" if metric in {"goals_total", "goal_status", "domain"} else "learners")


def test_drilldown_respects_roles_and_validates(client, login, coordinator, world):
    t = client.get("/api/analytics/drilldown", headers=login(world["teacher"]),
                   params={"school_year": SY, "metric": "active_learners"}).json()
    assert [l["learner_code"] for l in t["learners"]] == ["A2"]
    h = login(coordinator)
    assert client.get("/api/analytics/drilldown", headers=h, params={"metric": "nope"}).status_code == 422
    assert client.get("/api/analytics/drilldown", headers=h, params={"metric": "goal_status", "value": "bad"}).status_code == 422
    assert client.get("/api/analytics/drilldown", headers=h, params={"metric": "grade"}).status_code == 422


# --- Empty and definitions ---------------------------------------------------------------------


def test_empty_database(client, login, coordinator):
    h = login(coordinator)
    data = overview(client, h)
    assert data["caseload"]["active_learners"] == 0 and data["caseload"]["learners_by_grade"] == []
    assert data["caseload"]["iep_coverage_pct"] is None and data["goals"]["goals_total"] == 0
    assert data["goals"]["on_track_or_met_pct"] is None and data["goals"]["goals_by_domain_status"] == []
    act = client.get("/api/analytics/activity", headers=h, params={"school_year": SY}).json()
    assert sum(act["ilaw_per_month"]) == 0 and act["ilaw_linked_pct"] is None
    assert client.get("/api/analytics/filters", headers=h).json()["school_years"] == []


def test_definitions_cover_every_metric(client, login, coordinator):
    data = client.get("/api/analytics/definitions", headers=login(coordinator)).json()
    for key in ("active_learners", "iep_coverage_pct", "goals_by_status", "ilaw_linked_pct", "reviews_due_30d"):
        assert data["metrics"][key]["definition"]
    assert "assigned" in data["base_population"]
