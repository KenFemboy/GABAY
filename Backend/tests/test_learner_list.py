"""The learner list: steps, next actions, advisers, sorting and filters (mockups, phase 4)."""

import pytest
from sqlalchemy import event
from test_home import NoOcr, add_report, journey, new_learner, pinned_today  # noqa: F401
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

from app.models.user import Role

MINE = {"sort": "needs_action"}


def get_list(client, headers, **params):
    r = client.get("/api/learners", headers=headers, params=params)
    assert r.status_code == 200, r.text
    return r.json()


def by_code(data):
    return {i["learner_code"]: i for i in data["items"]}


def assign(client, headers, learner_id, teacher, school_year="2025-2026"):
    r = client.post(f"/api/learners/{learner_id}/assignments", headers=headers,
                    json={"user_id": teacher.id, "school_year": school_year})
    assert r.status_code == 201, r.text


@pytest.fixture
def every_step(client, coord_headers, storage, db_session, bank, learner_with_needs, embedder, active, pinned_today):
    """One learner per situation, keyed by code. Returns {code: learner id} plus the IEP used for tracking."""
    ids = {"A-EMPTY": new_learner(client, coord_headers, "A-EMPTY")["id"]}
    ids["B-CHECK"] = new_learner(client, coord_headers, "B-CHECK")["id"]
    report = add_report(client, coord_headers, ids["B-CHECK"], storage, db_session)
    ids["C-READING"] = new_learner(client, coord_headers, "C-READING")["id"]
    add_report(client, coord_headers, ids["C-READING"], storage, db_session, read=False)
    ids["D-GOALS"] = learner_with_needs(code="D-GOALS")["id"]
    ids["E-MATCHED"] = learner_with_needs(code="E-MATCHED")["id"]
    run = client.post(f"/api/learners/{ids['E-MATCHED']}/matching-runs", headers=coord_headers, json={"min_score": 0})
    assert run.status_code == 201, run.text
    ids["F-CHOSEN"] = learner_with_needs(code="F-CHOSEN")["id"]
    run = client.post(f"/api/learners/{ids['F-CHOSEN']}/matching-runs", headers=coord_headers,
                      json={"min_score": 0}).json()
    client.post(f"/api/recommendations/{run['needs'][0]['suggestions'][0]['id']}/accept", headers=coord_headers,
                json={})
    learner, iep = active(code="G-TRACK")
    ids["G-TRACK"] = learner["id"]
    return {"ids": ids, "report": report, "iep": iep}


EXPECTED = {  # code: (current step, state, the Coordinator's next action)
    "A-EMPTY": ("report", "not_started", "add_report"),
    "B-CHECK": ("findings", "needs_check", "check_findings"),
    "C-READING": ("report", "in_progress", None),
    "D-GOALS": ("goals", "in_progress", "choose_goals"),
    "E-MATCHED": ("goals", "needs_check", "choose_goals"),
    "F-CHOSEN": ("iep", "not_started", "start_iep"),
    "G-TRACK": ("tracking", "needs_check", None),  # logging the week is the Teacher's work
}


def test_list_agrees_with_the_learner_page_for_every_step(client, coord_headers, every_step):
    items = by_code(get_list(client, coord_headers))
    for code, (step, state, action) in EXPECTED.items():
        found = items[code]["journey"]
        assert (found["current"], found["state"]) == (step, state), code
        assert (found["next_action"] or {}).get("key") == action, code
        steps, current = journey(client, coord_headers, every_step["ids"][code])
        assert {s["key"]: s["state"] for s in found["steps"]} == steps, code
        assert found["current"] == current, code
    ids = every_step["ids"]
    assert items["B-CHECK"]["journey"]["next_action"]["to"] == (
        f"/learners/{ids['B-CHECK']}/assessments/{every_step['report']}/check")
    assert items["D-GOALS"]["journey"]["next_action"]["to"] == f"/learners/{ids['D-GOALS']}/goals"
    # The fields of before are still there.
    assert items["A-EMPTY"]["full_name"] and items["A-EMPTY"]["grade_level"] == "3"


def test_sort_by_needs_my_action_and_paging(client, coord_headers, every_step):
    data = get_list(client, coord_headers, **MINE)
    codes = [i["learner_code"] for i in data["items"]]
    assert codes[0] == "B-CHECK"
    assert set(codes[1:3]) == {"D-GOALS", "E-MATCHED"}
    assert codes[3:5] == ["F-CHOSEN", "A-EMPTY"]
    assert set(codes[5:]) == {"C-READING", "G-TRACK"}
    assert (data["total"], data["needs_action"]) == (7, 5)
    # Pages follow one another without gaps, and the count covers every page.
    pages = [get_list(client, coord_headers, **MINE, limit=3, offset=o) for o in (0, 3, 6)]
    assert [i["learner_code"] for p in pages for i in p["items"]] == codes
    assert {p["needs_action"] for p in pages} == {5}
    # Without the new parameters the list is by name, as before.
    plain = get_list(client, coord_headers)
    assert [i["last_name"] for i in plain["items"]] == sorted(i["last_name"] for i in plain["items"])
    assert plain["needs_action"] is None


def test_filter_by_step(client, coord_headers, every_step):
    for step, codes in {
        "report": {"A-EMPTY", "C-READING"}, "findings": {"B-CHECK"}, "goals": {"D-GOALS", "E-MATCHED"},
        "iep": {"F-CHOSEN"}, "tracking": {"G-TRACK"}, "done": set(),
    }.items():
        data = get_list(client, coord_headers, step=step)
        assert (set(by_code(data)), data["total"]) == (codes, len(codes)), step


def test_unknown_step_or_sort_is_rejected(client, coord_headers):
    assert client.get("/api/learners?step=ocr", headers=coord_headers).status_code == 422
    assert client.get("/api/learners?sort=score", headers=coord_headers).status_code == 422


def test_next_action_depends_on_the_role(client, coord_headers, every_step, make_user, login):
    teacher = make_user(Role.TEACHER)
    ids = every_step["ids"]
    for code in ("G-TRACK", "B-CHECK"):
        assign(client, coord_headers, ids[code], teacher)
    teacher_headers = login(teacher)
    data = get_list(client, teacher_headers, **MINE)
    assert [i["learner_code"] for i in data["items"]] == ["G-TRACK", "B-CHECK"]
    assert by_code(data)["G-TRACK"]["journey"]["next_action"] == {
        "key": "log_week", "to": f"/learners/{ids['G-TRACK']}/log"}
    assert by_code(data)["B-CHECK"]["journey"]["next_action"] is None
    assert data["needs_action"] == 1
    # Once the week is logged every step is done.
    goal = every_step["iep"]["goals"][0]
    r = client.post(f"/api/learners/{ids['G-TRACK']}/progress", headers=teacher_headers, json={
        "evidence_type": "probe", "iep_goal_id": goal["id"], "value": 40, "recorded_on": "2026-03-04"})
    assert r.status_code == 201, r.text
    done = by_code(get_list(client, teacher_headers, step="done"))["G-TRACK"]["journey"]
    assert (done["current"], done["state"], done["next_action"]) == (None, "done", None)
    # The list shows such a learner on step 5, so the Tracking filter keeps them.
    assert "G-TRACK" in by_code(get_list(client, teacher_headers, step="tracking"))
    # The School Head reads only.
    head = get_list(client, login(make_user(Role.SCHOOL_HEAD)), **MINE)
    assert (head["total"], head["needs_action"]) == (7, 0)


def test_continue_iep_links_to_the_draft(client, coord_headers, prepared):
    learner = prepared()[0]
    draft = create(client, coord_headers, learner["id"])["iep"]
    found = get_list(client, coord_headers)["items"][0]["journey"]
    assert (found["current"], found["state"]) == ("iep", "in_progress")
    assert found["next_action"] == {"key": "continue_iep", "to": f"/learners/{learner['id']}/ieps/{draft['id']}"}


def test_learners_who_left_need_nothing(client, coord_headers):
    learner = new_learner(client, coord_headers, "LEFT-1")
    client.patch(f"/api/learners/{learner['id']}", headers=coord_headers, json={"status": "transferred"})
    data = get_list(client, coord_headers, **MINE)
    assert data["items"][0]["journey"]["next_action"] is None and data["needs_action"] == 0


def test_advisers_and_adviser_filter(client, coord_headers, db_session, make_user, login):
    one, two = make_user(Role.TEACHER), make_user(Role.TEACHER)
    one.name, two.name = "Beth Reyes", "Al Cruz"
    db_session.commit()
    first = new_learner(client, coord_headers, "ADV-1")
    second = new_learner(client, coord_headers, "ADV-2")
    new_learner(client, coord_headers, "ADV-3")
    assign(client, coord_headers, first["id"], one)
    assign(client, coord_headers, first["id"], two)
    assign(client, coord_headers, second["id"], two)
    assign(client, coord_headers, second["id"], one, school_year="2024-2025")  # last year's teacher
    data = get_list(client, coord_headers)
    assert {c: i["advisers"] for c, i in by_code(data).items()} == {
        "ADV-1": ["Al Cruz", "Beth Reyes"], "ADV-2": ["Al Cruz"], "ADV-3": []}
    assert data["advisers"] == [{"id": two.id, "name": "Al Cruz"}, {"id": one.id, "name": "Beth Reyes"}]
    assert set(by_code(get_list(client, coord_headers, adviser=one.id))) == {"ADV-1"}
    assert set(by_code(get_list(client, coord_headers, adviser=two.id, search="adv-2"))) == {"ADV-2"}
    # A teacher's filter only offers the advisers of their own learners.
    mine = get_list(client, login(one))
    assert (set(by_code(mine)), [a["name"] for a in mine["advisers"]]) == ({"ADV-1"}, ["Al Cruz", "Beth Reyes"])


@pytest.mark.parametrize("params", [{}, MINE, {"step": "report"}])
def test_number_of_queries_does_not_grow_with_learners(client, coord_headers, db_session, storage, params):
    def count():
        seen = []
        bind = db_session.get_bind()

        def note(conn, cursor, statement, *rest):
            seen.append(statement)

        event.listen(bind, "before_cursor_execute", note)
        try:
            get_list(client, coord_headers, **params)
        finally:
            event.remove(bind, "before_cursor_execute", note)
        return len(seen)

    add_report(client, coord_headers, new_learner(client, coord_headers, "Q-0")["id"], storage, db_session, read=False)
    few = count()
    for n in range(1, 12):
        new_learner(client, coord_headers, f"Q-{n}")
    db_session.expire_all()
    assert count() <= few + 1  # +1: the signed-in user may be reloaded after expire_all
    assert few <= 14


# --- "Where your learners are" on the Coordinator's home (missing features, phase 2) -------------------


def home_steps(client, headers):
    r = client.get("/api/home", headers=headers)
    assert r.status_code == 200, r.text
    steps = r.json()["steps"]
    return steps and {"total": steps["total"], **{s["key"]: s["count"] for s in steps["steps"]}}


def test_home_counts_active_learners_at_each_step(client, coord_headers, every_step, make_user, login):
    assert home_steps(client, coord_headers) == {
        "total": 7, "report": 2, "findings": 1, "goals": 2, "iep": 1, "tracking": 1}
    # The counts agree with the list filtered by each step.
    for step in ("report", "findings", "goals", "iep", "tracking"):
        assert get_list(client, coord_headers, step=step)["total"] == home_steps(client, coord_headers)[step]
    # Inactive learners are not counted.
    ids = every_step["ids"]
    r = client.patch(f"/api/learners/{ids['A-EMPTY']}", headers=coord_headers, json={"status": "inactive"})
    assert r.status_code == 200, r.text
    assert home_steps(client, coord_headers)["report"] == 1
    # Other roles get no counts.
    for role in (Role.TEACHER, Role.SCHOOL_HEAD, Role.SYSTEM_ADMIN):
        assert home_steps(client, login(make_user(role))) is None


def test_home_step_counts_take_a_fixed_number_of_queries(client, coord_headers, db_session, storage):
    def count():
        seen = []
        bind = db_session.get_bind()

        def note(conn, cursor, statement, *rest):
            seen.append(statement)

        event.listen(bind, "before_cursor_execute", note)
        try:
            home_steps(client, coord_headers)
        finally:
            event.remove(bind, "before_cursor_execute", note)
        return len(seen)

    add_report(client, coord_headers, new_learner(client, coord_headers, "S-0")["id"], storage, db_session, read=False)
    few = count()
    for n in range(1, 12):
        new_learner(client, coord_headers, f"S-{n}")
    db_session.expire_all()
    assert count() <= few + 1  # +1: the signed-in user may be reloaded after expire_all
