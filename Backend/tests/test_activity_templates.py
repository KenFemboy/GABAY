"""Activity templates for Log the week: each person's own, at most 30."""

import pytest
from sqlalchemy import select
from test_iep import complete, create, prepared  # noqa: F401
from test_ilaw import active  # noqa: F401
from test_matching import bank, coord_headers, coordinator, embedder, learner_with_needs  # noqa: F401

from app.models.activity_template import MAX_TEMPLATES
from app.models.audit import AuditLog
from app.models.user import Role

URL = "/api/activity-templates"
BLENDING = {
    "title": "Blending with picture cards",
    "description": "Blend sounds with picture cards, then read 10 CVC words from the word wall.",
    "skills": [{"domain": "reading", "skill": "Phonics and decoding"}, {"domain": "reading", "skill": "phonics and decoding"},
               {"domain": "behavior_social", "skill": None}, {"domain": " ", "skill": ""}],
}


@pytest.fixture
def teacher(make_user, login):
    return login(make_user(Role.TEACHER))


def test_save_list_rename_and_delete_my_templates(client, teacher, db_session):
    r = client.post(URL, headers=teacher, json=BLENDING)
    assert r.status_code == 201, r.text
    saved = r.json()
    # Repeats and empty entries are dropped; a skill may be left out (any goal of that area without one).
    assert saved["skills"] == [{"domain": "reading", "skill": "Phonics and decoding"}, {"domain": "behavior_social", "skill": None}]
    client.post(URL, headers=teacher, json={"title": "art time"})

    listed = client.get(URL, headers=teacher).json()
    assert [t["title"] for t in listed["items"]] == ["art time", "Blending with picture cards"] and listed["limit"] == 30

    renamed = client.patch(f"{URL}/{saved['id']}", headers=teacher, json={"title": "  Picture-card blending  "})
    assert renamed.status_code == 200 and renamed.json()["title"] == "Picture-card blending"
    assert renamed.json()["description"] == BLENDING["description"]
    same = client.patch(f"{URL}/{saved['id']}", headers=teacher, json={"title": "ART TIME"})
    assert same.status_code == 409 and same.json()["error"]["message"] == "You already have a template called “ART TIME”."

    assert client.delete(f"{URL}/{saved['id']}", headers=teacher).status_code == 204
    assert [t["title"] for t in client.get(URL, headers=teacher).json()["items"]] == ["art time"]

    actions = [row.action for row in db_session.scalars(select(AuditLog).where(AuditLog.entity_type == "activity_template")
                                                         .order_by(AuditLog.id))]
    assert actions == ["template.create", "template.create", "template.update", "template.delete"]
    for row in db_session.scalars(select(AuditLog).where(AuditLog.entity_type == "activity_template")):
        assert "picture" not in (row.summary + str(row.details)).lower()


def test_templates_are_private_to_their_owner(client, teacher, make_user, login):
    mine = client.post(URL, headers=teacher, json=BLENDING).json()
    other = login(make_user(Role.TEACHER))
    assert client.get(URL, headers=other).json()["items"] == []
    assert client.patch(f"{URL}/{mine['id']}", headers=other, json={"title": "Taken"}).status_code == 404
    assert client.delete(f"{URL}/{mine['id']}", headers=other).status_code == 404
    # Two people may use the same name.
    assert client.post(URL, headers=other, json=BLENDING).status_code == 201

    coordinator_headers = login(make_user(Role.SNED_COORDINATOR))
    assert client.post(URL, headers=coordinator_headers, json=BLENDING).status_code == 201
    for role in (Role.SCHOOL_HEAD, Role.SYSTEM_ADMIN):
        assert client.get(URL, headers=login(make_user(role))).status_code == 403
    assert client.get(URL).status_code == 401


def test_at_most_thirty_templates_and_checked_fields(client, teacher):
    for n in range(MAX_TEMPLATES):
        assert client.post(URL, headers=teacher, json={"title": f"Activity {n}"}).status_code == 201
    full = client.post(URL, headers=teacher, json={"title": "One more"})
    assert full.status_code == 409 and full.json()["error"]["code"] == "template_limit"
    assert full.json()["error"]["message"] == "You have 30 templates, the most allowed. Delete one first."

    for bad in ({"title": "   "}, {"title": "x" * 151}, {"title": "ok", "description": "x" * 5001},
                {"title": "ok", "skills": [{"domain": "reading", "skill": "x"}] * 21}):
        assert client.post(URL, headers=teacher, json=bad).status_code == 422, bad


def test_log_the_week_gets_each_goals_skill(client, coord_headers, active):
    learner, iep = active()
    goals = client.get(f"/api/learners/{learner['id']}/ilaw/active-iep", headers=coord_headers).json()["iep"]["goals"]
    by_id = {g["id"]: g for g in iep["goals"]}
    assert all(g["skill_name"] == by_id[g["id"]]["skill_name"] for g in goals)
    assert any(g["skill_name"] for g in goals)
