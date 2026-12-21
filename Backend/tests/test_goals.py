"""Stage 7: goal bank - taxonomy, goals, versioning, status, embeddings, seed."""

import hashlib
import os
import re
from pathlib import Path

import numpy as np
import pytest
from sqlalchemy import event, func, insert, select, update

from app.core.config import get_settings
from app.main import app
from app.models.audit import AuditLog
from app.models.goal import Goal, GoalDomain, GoalEmbedding, GoalSkill, GoalVersion
from app.models.user import Role
from app.scripts.seed_goal_bank import load_seed, seed
from app.services import embedding_service, goal_service
from app.services.embedding_service import get_embedder


class FakeEmbedder:
    """Deterministic bag-of-words hashing embedder: shared words -> similar vectors."""

    model = "fake-bow-384"

    def __init__(self):
        self.calls = 0
        self.texts: list[str] = []

    def embed(self, texts):
        self.calls += 1
        self.texts.extend(texts)
        out = np.zeros((len(texts), 384), dtype=np.float32)
        for i, text in enumerate(texts):
            for word in re.findall(r"[a-z]+", text.lower()):
                if len(word) > 3:
                    out[i, int(hashlib.md5(word.encode(), usedforsecurity=False).hexdigest(), 16) % 384] += 1
        return embedding_service._normalize(out)


@pytest.fixture
def embedder(client):
    fake = FakeEmbedder()
    app.dependency_overrides[get_embedder] = lambda: fake
    yield fake
    app.dependency_overrides.pop(get_embedder, None)


@pytest.fixture
def coord_headers(login, make_user):
    return login(make_user(Role.SNED_COORDINATOR))


@pytest.fixture
def reviewer_headers(login, make_user):
    """A second Coordinator: the one who wrote a goal can't activate it (GOAL_REVIEW_SECOND_PERSON)."""
    return login(make_user(Role.SNED_COORDINATOR))


@pytest.fixture
def taxonomy(db_session):
    """Two domains with skills, created directly."""
    reading = GoalDomain(code="reading", name="Reading", sort_order=1)
    math = GoalDomain(code="mathematics", name="Mathematics", sort_order=2)
    db_session.add_all([reading, math])
    db_session.flush()
    skills = {
        "decoding": GoalSkill(domain_id=reading.id, code="decoding", name="Phonics and decoding"),
        "comprehension": GoalSkill(domain_id=reading.id, code="comprehension", name="Comprehension"),
        "subtraction": GoalSkill(domain_id=math.id, code="addition_subtraction", name="Addition and subtraction"),
    }
    db_session.add_all(skills.values())
    db_session.commit()
    return {"reading": reading, "math": math, **skills}


def goal_payload(t, **overrides):
    data = {
        "domain_id": t["reading"].id,
        "skill_id": t["decoding"].id,
        "statement": "Given 20 CVC words, the learner will decode them with 80% accuracy.",
        "measurement_method": "percent_accuracy",
        "target_value": 80,
        "target_unit": "percent",
        "criterion": "in 3 consecutive probes",
        "grade_band": "K-3",
    }
    data.update(overrides)
    return data


def create(client, headers, t, **overrides):
    response = client.post("/api/goals", headers=headers, json=goal_payload(t, **overrides))
    assert response.status_code == 201, response.text
    return response.json()


def activate(client, headers, goal_id):
    response = client.post(f"/api/goals/{goal_id}/activate", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


# --- CRUD, validation, permissions ---------------------------------------------


def test_create_goal_draft_with_generated_code(client, coord_headers, taxonomy, embedder):
    goal = create(client, coord_headers, taxonomy)
    assert goal["code"] == "RD-001" and goal["status"] == "draft"
    v = goal["current_version"]
    assert v["version_number"] == 1 and v["domain"]["code"] == "reading" and v["skill"]["code"] == "decoding"
    assert v["target_value"] == 80 and v["measurement_method"] == "percent_accuracy"
    assert goal["versions"][0]["id"] == v["id"] and goal["in_use"] is False and goal["indexed"] is False
    assert create(client, coord_headers, taxonomy)["code"] == "RD-002"

    custom = create(client, coord_headers, taxonomy, code="rd-050")
    assert custom["code"] == "RD-050"
    dup = client.post("/api/goals", headers=coord_headers, json={**goal_payload(taxonomy), "code": "RD-050"})
    assert dup.status_code == 409


def test_goal_validation(client, coord_headers, taxonomy, embedder):
    bad_skill = client.post(
        "/api/goals", headers=coord_headers, json=goal_payload(taxonomy, skill_id=taxonomy["subtraction"].id)
    )
    assert bad_skill.status_code == 422 and bad_skill.json()["error"]["code"] == "invalid_skill"
    for field, value in [("measurement_method", "vibes"), ("target_unit", "apples"), ("statement", "short"),
                         ("target_value", -1), ("grade_band", "12-13")]:
        r = client.post("/api/goals", headers=coord_headers, json=goal_payload(taxonomy, **{field: value}))
        assert r.status_code == 422, field


def test_readers_see_only_active_goals(client, coord_headers, reviewer_headers, taxonomy, make_user, login, embedder):
    draft = create(client, coord_headers, taxonomy)
    active = create(client, coord_headers, taxonomy, statement="Given a Grade 1 passage, the learner will read 40 words per minute.")
    activate(client, reviewer_headers, active["id"])

    for role in (Role.TEACHER, Role.SCHOOL_HEAD):
        headers = login(make_user(role))
        listed = client.get("/api/goals", headers=headers).json()
        assert [g["id"] for g in listed["items"]] == [active["id"]]
        assert client.get(f"/api/goals/{draft['id']}", headers=headers).status_code == 404
        assert client.get(f"/api/goals/{active['id']}", headers=headers).status_code == 200
        assert client.post("/api/goals", headers=headers, json=goal_payload(taxonomy)).status_code == 403
        assert client.post(f"/api/goals/{active['id']}/archive", headers=headers).status_code == 403
        assert client.get("/api/goals/index-status", headers=headers).status_code == 403

    admin = login(make_user(Role.SYSTEM_ADMIN))
    assert client.get("/api/goals", headers=admin).status_code == 403
    assert client.get("/api/goals").status_code == 401
    # The Coordinator sees both and can filter by status.
    assert client.get("/api/goals", headers=coord_headers).json()["total"] == 2
    assert client.get("/api/goals?status=draft", headers=coord_headers).json()["items"][0]["id"] == draft["id"]


def test_goal_filters(client, coord_headers, taxonomy, embedder):
    create(client, coord_headers, taxonomy)
    create(client, coord_headers, taxonomy, skill_id=taxonomy["comprehension"].id, grade_band="4-6",
           measurement_method="trials", target_value=4, target_unit="trials",
           statement="After reading a passage, the learner will answer inferential questions in 4 of 5 trials.")
    create(client, coord_headers, taxonomy, domain_id=taxonomy["math"].id, skill_id=taxonomy["subtraction"].id,
           statement="Given counters, the learner will solve subtraction problems with 80% accuracy.", grade_band="any")

    def codes(query):
        return sorted(g["code"] for g in client.get(f"/api/goals?{query}", headers=coord_headers).json()["items"])

    assert codes(f"domain={taxonomy['math'].id}") == ["MA-001"]
    assert codes(f"skill={taxonomy['comprehension'].id}") == ["RD-002"]
    assert codes("method=trials") == ["RD-002"]
    assert codes("grade_band=K-3") == ["MA-001", "RD-001"]  # "any" matches every band
    assert codes("q=subtraction") == ["MA-001"]
    assert codes("q=rd-002") == ["RD-002"]


# --- Status ----------------------------------------------------------------------


def test_status_flow_and_delete(client, coord_headers, reviewer_headers, taxonomy, embedder, db_session):
    goal = create(client, coord_headers, taxonomy)
    gid = goal["id"]
    assert activate(client, reviewer_headers, gid)["status"] == "active"
    assert client.delete(f"/api/goals/{gid}", headers=coord_headers).status_code == 409  # not a draft
    assert client.post(f"/api/goals/{gid}/archive", headers=coord_headers).json()["status"] == "archived"
    edit = client.patch(f"/api/goals/{gid}", headers=coord_headers, json={"target_value": 90})
    assert edit.status_code == 409 and edit.json()["error"]["code"] == "goal_archived"
    assert activate(client, reviewer_headers, gid)["status"] == "active"

    draft = create(client, coord_headers, taxonomy)
    assert client.delete(f"/api/goals/{draft['id']}", headers=coord_headers).status_code == 204
    assert db_session.get(Goal, draft["id"]) is None


def test_the_writer_cannot_activate_their_own_goal(client, coord_headers, reviewer_headers, taxonomy, embedder, db_session):
    goal = create(client, coord_headers, taxonomy)
    assert goal["can_activate"] is False and goal["reviewed_by_name"] is None
    refused = client.post(f"/api/goals/{goal['id']}/activate", headers=coord_headers)
    assert refused.status_code == 403
    assert refused.json()["error"] == {**refused.json()["error"], "code": "second_person_required",
                                       "message": "Ask another Coordinator to review this goal."}
    assert db_session.get(Goal, goal["id"]).status == "draft"

    # The list tells each Coordinator whether they may activate it; other readers never can.
    def listed(headers):
        return next(g for g in client.get("/api/goals", headers=headers, params={"status": "draft"}).json()["items"]
                    if g["id"] == goal["id"])
    mine, theirs = listed(coord_headers), listed(reviewer_headers)
    assert (mine["can_activate"], theirs["can_activate"]) == (False, True)
    assert mine["created_by_name"].startswith("Test sned_coordinator")

    done = activate(client, reviewer_headers, goal["id"])
    assert done["status"] == "active" and done["can_activate"] is False
    assert done["reviewed_by_name"] and done["reviewed_by_name"] != done["created_by_name"] and done["reviewed_at"]

    # Archived and activated again: still not by the person who wrote it.
    client.post(f"/api/goals/{goal['id']}/archive", headers=coord_headers)
    assert client.post(f"/api/goals/{goal['id']}/activate", headers=coord_headers).status_code == 403
    # The reviewer may correct the wording of a draft and still activate it.
    other = create(client, coord_headers, taxonomy, statement="Given picture cards, the learner will name 8 of 10 objects.")
    reworded = client.patch(f"/api/goals/{other['id']}", headers=reviewer_headers,
                            json={"statement": "Given picture cards, the learner will name 9 of 10 objects."})
    assert reworded.status_code == 200
    assert activate(client, reviewer_headers, other["id"])["status"] == "active"


def test_one_coordinator_school_can_turn_the_second_check_off(client, coord_headers, taxonomy, embedder, make_user, login,
                                                              db_session):
    goal = create(client, coord_headers, taxonomy)
    teacher, admin = login(make_user(Role.TEACHER)), login(make_user(Role.SYSTEM_ADMIN))
    assert client.get("/api/settings", headers=teacher).json() == {"goal_review_second_person": True}
    assert client.patch("/api/settings", headers=coord_headers, json={"goal_review_second_person": False}).status_code == 403
    assert client.patch("/api/settings", headers=teacher, json={"goal_review_second_person": False}).status_code == 403

    r = client.patch("/api/settings", headers=admin, json={"goal_review_second_person": False})
    assert r.status_code == 200 and r.json() == {"goal_review_second_person": False}
    entry = db_session.scalars(select(AuditLog).where(AuditLog.action == "settings.update")).one()
    assert entry.category == "admin" and entry.details == {"goal_review_second_person": {"from": True, "to": False}}
    # Saving the same value again changes nothing and logs nothing.
    client.patch("/api/settings", headers=admin, json={"goal_review_second_person": False})
    assert db_session.scalar(select(func.count()).select_from(AuditLog).where(AuditLog.action == "settings.update")) == 1

    assert client.get(f"/api/goals/{goal['id']}", headers=coord_headers).json()["can_activate"] is True
    assert activate(client, coord_headers, goal["id"])["reviewed_by_name"] == client.get(
        "/api/auth/me", headers=coord_headers).json()["name"]

    client.patch("/api/settings", headers=admin, json={"goal_review_second_person": True})
    assert client.get("/api/settings", headers=coord_headers).json() == {"goal_review_second_person": True}


def test_second_check_default_comes_from_the_environment(client, coord_headers, taxonomy, embedder, monkeypatch):
    monkeypatch.setattr(get_settings(), "goal_review_second_person", False)
    goal = create(client, coord_headers, taxonomy)
    assert client.get("/api/settings", headers=coord_headers).json() == {"goal_review_second_person": False}
    assert activate(client, coord_headers, goal["id"])["status"] == "active"


def test_activation_requires_active_taxonomy(client, coord_headers, reviewer_headers, taxonomy, embedder):
    goal = create(client, coord_headers, taxonomy)
    client.patch(f"/api/goal-taxonomy/skills/{taxonomy['decoding'].id}", headers=coord_headers, json={"is_active": False})
    response = client.post(f"/api/goals/{goal['id']}/activate", headers=reviewer_headers)
    assert response.status_code == 422 and response.json()["error"]["code"] == "inactive_taxonomy"


# --- Versioning -------------------------------------------------------------------


def test_edit_unused_goal_in_place(client, coord_headers, taxonomy, embedder):
    goal = create(client, coord_headers, taxonomy)
    result = client.patch(f"/api/goals/{goal['id']}", headers=coord_headers,
                          json={"target_value": 90, "change_note": "Raised target"}).json()
    assert result["new_version"] is False
    assert result["goal"]["current_version"]["version_number"] == 1
    assert result["goal"]["current_version"]["target_value"] == 90
    assert len(result["goal"]["versions"]) == 1
    # No-op edit changes nothing.
    again = client.patch(f"/api/goals/{goal['id']}", headers=coord_headers, json={"target_value": 90}).json()
    assert again["new_version"] is False


def test_edit_used_goal_creates_new_version(client, coord_headers, reviewer_headers, taxonomy, embedder, db_session):
    goal = create(client, coord_headers, taxonomy)
    activate(client, reviewer_headers, goal["id"])
    v1_id = goal["current_version"]["id"]
    goal_service.record_goal_usage(db_session, v1_id, "iep_goal", 7)
    goal_service.record_goal_usage(db_session, v1_id, "iep_goal", 7)  # idempotent
    goal_service.record_goal_usage(db_session, v1_id, "goal_recommendation", 3)  # accepted, not in an IEP
    db_session.commit()

    detail = client.get(f"/api/goals/{goal['id']}", headers=coord_headers).json()
    assert detail["in_use"] is True and detail["current_version"]["usage_count"] == 2
    assert detail["current_version"]["used_in_ieps"] == 1

    new_text = "Given 20 CVC words, the learner will decode them aloud with 90% accuracy."
    result = client.patch(f"/api/goals/{goal['id']}", headers=coord_headers,
                          json={"statement": new_text, "target_value": 90, "change_note": "Harder"}).json()
    assert result["new_version"] is True
    current = result["goal"]["current_version"]
    assert current["version_number"] == 2 and current["statement"] == new_text and current["usage_count"] == 0
    assert result["goal"]["in_use"] is False
    assert [v["version_number"] for v in result["goal"]["versions"]] == [2, 1]

    db_session.expire_all()
    v1 = db_session.get(GoalVersion, v1_id)
    assert v1.statement == goal_payload(taxonomy)["statement"] and v1.target_value == 80  # unchanged

    # The goal stays active, and a used goal cannot be deleted even as a draft.
    assert result["goal"]["status"] == "active"
    assert db_session.scalar(select(func.count(GoalVersion.id))) == 2


def test_used_draft_cannot_be_deleted(client, coord_headers, taxonomy, embedder, db_session):
    goal = create(client, coord_headers, taxonomy)
    goal_service.record_goal_usage(db_session, goal["current_version"]["id"], "iep_goal", 1)
    db_session.commit()
    response = client.delete(f"/api/goals/{goal['id']}", headers=coord_headers)
    assert response.status_code == 409 and response.json()["error"]["code"] == "goal_in_use"


# --- Taxonomy ---------------------------------------------------------------------


def test_taxonomy_management(client, coord_headers, taxonomy, make_user, login, embedder):
    created = client.post("/api/goal-taxonomy/domains", headers=coord_headers,
                          json={"code": "motor", "name": "Motor skills"})
    assert created.status_code == 201
    assert client.post("/api/goal-taxonomy/domains", headers=coord_headers,
                       json={"code": "motor", "name": "Again"}).status_code == 409
    skill = client.post("/api/goal-taxonomy/skills", headers=coord_headers,
                        json={"domain_id": created.json()["id"], "code": "fine_motor", "name": "Fine motor"})
    assert skill.status_code == 201
    renamed = client.patch(f"/api/goal-taxonomy/skills/{skill.json()['id']}", headers=coord_headers,
                           json={"name": "Fine motor skills", "is_active": False})
    assert renamed.json()["name"] == "Fine motor skills" and renamed.json()["is_active"] is False

    # Readers do not see inactive skills; the Coordinator does.
    teacher = login(make_user(Role.TEACHER))
    t = client.get("/api/goal-taxonomy", headers=teacher).json()["domains"]
    assert all(s["is_active"] for d in t for s in d["skills"])
    c = client.get("/api/goal-taxonomy", headers=coord_headers).json()["domains"]
    assert any(not s["is_active"] for d in c for s in d["skills"])
    assert client.post("/api/goal-taxonomy/domains", headers=teacher, json={"code": "x1", "name": "X"}).status_code == 403

    # A skill used by goals cannot move domains.
    create(client, coord_headers, taxonomy)
    move = client.patch(f"/api/goal-taxonomy/skills/{taxonomy['decoding'].id}", headers=coord_headers,
                        json={"domain_id": taxonomy["math"].id})
    assert move.status_code == 409


# --- Embeddings --------------------------------------------------------------------


def test_reindex_is_idempotent_and_tracks_changes(client, coord_headers, reviewer_headers, taxonomy, embedder, db_session):
    a = create(client, coord_headers, taxonomy)
    b = create(client, coord_headers, taxonomy, domain_id=taxonomy["math"].id, skill_id=taxonomy["subtraction"].id,
               statement="Given counters, the learner will solve subtraction problems with 80% accuracy.")
    draft = create(client, coord_headers, taxonomy)
    activate(client, reviewer_headers, a["id"])
    activate(client, reviewer_headers, b["id"])

    status = client.get("/api/goals/index-status", headers=coord_headers).json()
    assert status == {"model": "fake-bow-384", "active_goals": 2, "indexed": 0, "missing_or_stale": 2}

    first = client.post("/api/goals/reindex", headers=coord_headers).json()
    assert (first["created"], first["updated"], first["unchanged"], first["removed"]) == (2, 0, 0, 0)
    assert first["status"]["indexed"] == 2
    count = db_session.scalar(select(func.count(GoalEmbedding.id)))
    assert count == 2

    second = client.post("/api/goals/reindex", headers=coord_headers).json()
    assert (second["created"], second["updated"], second["unchanged"], second["removed"]) == (0, 0, 2, 0)
    assert db_session.scalar(select(func.count(GoalEmbedding.id))) == 2  # no duplicates

    # Editing an unused active goal -> exactly one row refreshed in place.
    client.patch(f"/api/goals/{a['id']}", headers=coord_headers, json={"statement": a["current_version"]["statement"] + " Daily."})
    assert client.get(f"/api/goals/{a['id']}", headers=coord_headers).json()["indexed"] is False
    third = client.post("/api/goals/reindex", headers=coord_headers).json()
    assert (third["created"], third["updated"], third["unchanged"]) == (0, 1, 1)
    assert client.get(f"/api/goals/{a['id']}", headers=coord_headers).json()["indexed"] is True

    # Archiving removes the vector; drafts are never indexed.
    client.post(f"/api/goals/{b['id']}/archive", headers=coord_headers)
    fourth = client.post("/api/goals/reindex", headers=coord_headers).json()
    assert fourth["removed"] == 1
    ids = set(db_session.scalars(select(GoalEmbedding.goal_version_id)).all())
    assert ids == {a["current_version"]["id"]}
    assert draft["current_version"]["id"] not in ids


def test_new_version_replaces_old_vector(client, coord_headers, reviewer_headers, taxonomy, embedder, db_session):
    goal = create(client, coord_headers, taxonomy)
    activate(client, reviewer_headers, goal["id"])
    client.post("/api/goals/reindex", headers=coord_headers)
    goal_service.record_goal_usage(db_session, goal["current_version"]["id"], "iep_goal", 3)
    db_session.commit()
    v2 = client.patch(f"/api/goals/{goal['id']}", headers=coord_headers, json={"target_value": 95}).json()
    assert v2["new_version"] is True
    result = client.post("/api/goals/reindex", headers=coord_headers).json()
    assert (result["created"], result["removed"]) == (1, 1)
    ids = db_session.scalars(select(GoalEmbedding.goal_version_id)).all()
    assert ids == [v2["goal"]["current_version"]["id"]]


def test_semantic_search(client, coord_headers, reviewer_headers, taxonomy, embedder, make_user, login):
    subtraction = create(client, coord_headers, taxonomy, domain_id=taxonomy["math"].id,
                         skill_id=taxonomy["subtraction"].id,
                         statement="Given counters, the learner will solve single-digit subtraction problems with 80% accuracy.")
    decoding = create(client, coord_headers, taxonomy)
    hidden = create(client, coord_headers, taxonomy, statement="Subtraction subtraction subtraction problems for drafts only.")
    for g in (subtraction, decoding):
        activate(client, reviewer_headers, g["id"])
    client.post("/api/goals/reindex", headers=coord_headers)

    teacher = login(make_user(Role.TEACHER))
    hits = client.get("/api/goals/search", headers=teacher,
                      params={"q": "Has difficulty with subtraction and word problems."}).json()["items"]
    assert hits[0]["goal"]["id"] == subtraction["id"]
    assert hidden["id"] not in [h["goal"]["id"] for h in hits]  # drafts are never searchable
    assert hits[0]["score"] > hits[-1]["score"]
    assert client.get("/api/goals/search", headers=teacher, params={"q": "ab"}).status_code == 422


def test_embedding_model_unavailable_returns_503(client, coord_headers, reviewer_headers, taxonomy):
    class Broken:
        model = "broken"

        def embed(self, texts):
            raise embedding_service.EmbeddingUnavailable("no model")

    app.dependency_overrides[get_embedder] = lambda: Broken()
    try:
        goal = create(client, coord_headers, taxonomy)
        activate(client, reviewer_headers, goal["id"])
        r = client.post("/api/goals/reindex", headers=coord_headers)
        assert r.status_code == 503 and r.json()["error"]["code"] == "embeddings_unavailable"
    finally:
        app.dependency_overrides.pop(get_embedder, None)


def test_reindex_if_needed_only_when_needed(db_session, client, coord_headers, reviewer_headers, taxonomy, embedder):
    goal = create(client, coord_headers, taxonomy)
    activate(client, reviewer_headers, goal["id"])
    assert embedding_service.reindex_if_needed(db_session, embedder)["created"] == 1
    calls = embedder.calls
    assert embedding_service.reindex_if_needed(db_session, embedder) is None
    assert embedder.calls == calls


# --- Seed --------------------------------------------------------------------------


def test_seed_loads_drafts_and_is_idempotent(db_session):
    data = load_seed()
    counts = seed(db_session, data)
    n_skills = sum(len(d["skills"]) for d in data["domains"])
    assert counts == {"domains": len(data["domains"]), "skills": n_skills, "goals": len(data["goals"]), "goals_skipped": 0}
    assert len(data["goals"]) >= 45
    statuses = set(db_session.scalars(select(Goal.status)).all())
    assert statuses == {"draft"}
    assert {d.code for d in db_session.scalars(select(GoalDomain))} == {
        "reading", "writing", "mathematics", "behavior_social", "communication", "motor", "self_help", "cognitive", "other"
    }

    # Every starter goal is measurable: a number in the statement and a target.
    for g in data["goals"]:
        assert re.search(r"\d", g["statement"]), g["code"]
        assert g["target_value"] > 0

    # The Coordinator edits one; reseeding changes nothing.
    goal = db_session.scalar(select(Goal).where(Goal.code == "RD-004"))
    goal.current_version.statement = "Edited by the Coordinator: decode 20 CVC words with 85% accuracy."
    db_session.commit()
    again = seed(db_session, data)
    assert again == {"domains": 0, "skills": 0, "goals": 0, "goals_skipped": len(data["goals"])}
    db_session.expire_all()
    assert db_session.scalar(select(Goal).where(Goal.code == "RD-004")).current_version.statement.startswith("Edited")


# --- Real model (optional) --------------------------------------------------------


def _model_cached() -> bool:
    settings = get_settings()
    cache = Path(settings.embedding_cache_dir)
    slug = settings.embedding_model.split("/")[-1]
    return os.environ.get("RUN_EMBEDDING_TESTS") == "1" or (cache.exists() and any(slug in str(p) for p in cache.rglob("*")))


@pytest.mark.skipif(not _model_cached(), reason="embedding model not downloaded (set RUN_EMBEDDING_TESTS=1)")
def test_real_model_ranks_related_goal_first():
    settings = get_settings()
    real = embedding_service.FastEmbedEmbedder(settings.embedding_model, settings.embedding_cache_dir)
    vectors = real.embed([
        "Reads simple CVC words with support.",
        "Phonics and decoding: the learner will decode CVC words with 80% accuracy.",
        "Addition and subtraction: the learner will solve subtraction problems with counters.",
    ])
    assert vectors.shape == (3, 384)
    assert float(vectors[0] @ vectors[1]) > float(vectors[0] @ vectors[2])


# --- Goal bank filters and counts on the server (missing features, phase 13) ----------------------


def bank(client, headers, query=""):
    r = client.get(f"/api/goals?counts=true&{query}", headers=headers)
    assert r.status_code == 200, r.text
    data = r.json()
    return data["counts"], sorted(g["code"] for g in data["items"]), data["total"]


def test_goal_bank_counts_follow_the_other_filters(client, coord_headers, reviewer_headers, taxonomy, embedder,
                                                    make_user, login):
    reading, math = taxonomy["reading"].id, taxonomy["math"].id
    rd1 = create(client, coord_headers, taxonomy)
    create(client, coord_headers, taxonomy, skill_id=taxonomy["comprehension"].id, grade_band="4-6",
           statement="After reading a passage, the learner will answer 3 questions about it.")
    ma1 = create(client, coord_headers, taxonomy, domain_id=math, skill_id=taxonomy["subtraction"].id,
                 statement="Given counters, the learner will subtract within 10 with 80% accuracy.", grade_band="any")
    activate(client, reviewer_headers, rd1["id"])
    activate(client, reviewer_headers, ma1["id"])

    counts, codes, total = bank(client, coord_headers, "status=active")
    assert (codes, total) == (["MA-001", "RD-001"], 2)
    assert counts == {"areas": {str(reading): 1, str(math): 1}, "statuses": {"active": 2, "draft": 1},
                      "area_ids": sorted([reading, math])}

    # An area: the pills still count every area; the tabs count that area only.
    counts, codes, _ = bank(client, coord_headers, f"status=draft&domain={reading}")
    assert codes == ["RD-002"]
    assert counts["areas"] == {str(reading): 1}  # Mathematics has no draft
    assert counts["statuses"] == {"active": 1, "draft": 1}

    # A skill counts like an area in the tabs, but the pills leave it out.
    counts, codes, _ = bank(client, coord_headers, f"status=active&domain={reading}&skill={taxonomy['comprehension'].id}")
    assert codes == [] and counts["statuses"] == {"draft": 1} and counts["areas"] == {str(reading): 1, str(math): 1}

    # Search and grades narrow everything; "any" grade goals match every grade.
    counts, codes, _ = bank(client, coord_headers, "status=active&grade_band=4-6")
    assert codes == ["MA-001"] and counts["statuses"] == {"active": 1, "draft": 1}
    counts, codes, _ = bank(client, coord_headers, "status=active&q=subtract")
    assert codes == ["MA-001"] and counts["areas"] == {str(math): 1} and counts["statuses"] == {"active": 1}
    assert bank(client, coord_headers, "q=nothing like this")[0]["area_ids"] == sorted([reading, math])

    # Other readers count active goals only.
    teacher = login(make_user(Role.TEACHER))
    counts, codes, _ = bank(client, teacher, "status=draft")
    assert codes == ["MA-001", "RD-001"] and counts["statuses"] == {"active": 2}

    # Without counts=true the answer is as before.
    plain = client.get("/api/goals", headers=coord_headers).json()
    assert plain["counts"] is None and plain["total"] == 3


def add_goals(db_session, taxonomy, first: int, last: int) -> None:
    """Goals straight into the database: thousands in a second."""
    statuses = ("active", "draft", "archived")
    areas = [(taxonomy["reading"].id, taxonomy["decoding"].id), (taxonomy["math"].id, taxonomy["subtraction"].id)]
    ids = range(first, last + 1)
    db_session.execute(insert(Goal), [{"id": i, "code": f"BK-{i:04d}", "status": statuses[i % 3]} for i in ids])
    db_session.execute(insert(GoalVersion), [{
        "id": i, "goal_id": i, "version_number": 1, "domain_id": areas[i % 2][0], "skill_id": areas[i % 2][1],
        "statement": f"Given {i} picture cards, the learner will name 8 of 10.", "measurement_method": "percent_accuracy",
        "target_value": 80, "target_unit": "percent", "grade_band": "K-3",
    } for i in ids])
    db_session.execute(update(Goal).where(Goal.id.in_(ids)).values(current_version_id=Goal.id))
    db_session.commit()


@pytest.mark.parametrize("query", ["", "status=draft", "q=picture&grade_band=K-3&offset=100"])
def test_goal_bank_takes_a_fixed_number_of_queries(client, coord_headers, taxonomy, db_session, query):
    def count():
        seen = []
        bind = db_session.get_bind()

        def note(conn, cursor, statement, *rest):
            seen.append(statement)

        event.listen(bind, "before_cursor_execute", note)
        try:
            counts, codes, total = bank(client, coord_headers, f"limit=50&{query}")
        finally:
            event.remove(bind, "before_cursor_execute", note)
        return len(seen), counts, codes, total

    add_goals(db_session, taxonomy, 1, 150)
    few, *_ = count()
    add_goals(db_session, taxonomy, 151, 2000)
    db_session.expire_all()
    many, counts, codes, total = count()
    assert many <= few + 1  # +1: the signed-in user may be reloaded after expire_all
    assert few <= 14
    assert len(codes) == 50
    assert sum(counts["statuses"].values()) == 2000 and len(counts["area_ids"]) == 2
    assert total == (2000 if query == "" or "q=" in query else 667)
