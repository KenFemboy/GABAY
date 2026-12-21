"""Stage 14: audit logging and security. Synthetic data only."""

import csv
import io
import json
import logging
import os
from datetime import UTC, datetime

import pytest
from conftest import DEFAULT_PASSWORD
from sqlalchemy import func, select, text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import sessionmaker
from test_evaluations import FakeModel, ai_on, frozen, good_draft, preview, setup, use_model  # noqa: F401
from test_extraction import NoOcr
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
from app.core.log_redaction import redact
from app.models.audit import AuditCategory, AuditImmutableError, AuditLog
from app.models.learner import LearnerAssignment
from app.models.user import Role
from app.scripts.make_ocr_samples import FORMAL_REPORT_PAGES, text_layer_pdf
from app.services import audit
from app.services.evaluation_ai import AiUnavailable
from app.workers.ocr_worker import process_one

# --- helpers ---------------------------------------------------------------------------------


def rows(db, **where) -> list[AuditLog]:
    db.expire_all()
    stmt = select(AuditLog).order_by(AuditLog.id)
    for key, value in where.items():
        stmt = stmt.where(getattr(AuditLog, key) == value)
    return list(db.scalars(stmt))


def one(db, action: str) -> AuditLog:
    found = rows(db, action=action)
    assert found, f"no audit row for {action}; have {[r.action for r in rows(db)]}"
    return found[-1]


def assert_clean(db, *forbidden: str) -> None:
    """No audit row's summary or details contains any of the forbidden strings."""
    for row in rows(db):
        blob = (row.summary + " " + json.dumps(row.details, default=str)).lower()
        for needle in forbidden:
            assert needle.lower() not in blob, f"{needle!r} leaked into audit row {row.action}: {blob}"


@pytest.fixture
def make_learner(client, coord_headers):
    counter = {"n": 0}

    def _make(**overrides):
        counter["n"] += 1
        payload = {"learner_code": f"AU-{counter['n']}", "first_name": "Rosa", "last_name": f"Villanueva{counter['n']}",
                   "birth_date": "2016-06-15", "sex": "female", "grade_level": "3", "section": "Rosal",
                   "school_year": "2025-2026", **overrides}
        response = client.post("/api/learners", headers=coord_headers, json=payload)
        assert response.status_code == 201, response.text
        return response.json()

    return _make


@pytest.fixture
def with_document(client, coord_headers, storage, db_session, make_learner):
    """Learner + assessment with an uploaded text-layer PDF that has been through OCR."""
    learner = make_learner()
    aid = client.post("/api/assessments", headers=coord_headers, json={
        "learner_id": learner["id"], "assessment_type": "formal", "assessment_date": "2025-07-15",
        "assessor": "Psychologist"}).json()["id"]
    r = client.post(f"/api/assessments/{aid}/document", headers=coord_headers,
                    files={"file": ("Rosa_Villanueva_report.pdf", text_layer_pdf(FORMAL_REPORT_PAGES), "application/pdf")})
    assert r.status_code == 200, r.text
    assert client.post(f"/api/assessments/{aid}/process", headers=coord_headers).status_code == 202
    process_one(sessionmaker(bind=db_session.get_bind(), autoflush=False), storage, NoOcr())
    db_session.expire_all()
    return learner, aid


# --- Sanitizer ---------------------------------------------------------------------------------


def test_sanitize_drops_secrets_and_record_text():
    clean = audit.sanitize({
        "password": "hunter2", "new_password": "x", "access_token": "abc", "OPENAI_API_KEY": "sk-1",
        "Authorization": "Bearer x", "jwt": "eyJ", "client_secret": "s",
        "raw_text": "OCR page text", "reviewed_text": "t", "statement": "goal text", "narrative": "n",
        "note": "observation", "content": {"summary": "x"}, "full_name": "Rosa V", "reason": "why",
        "status": "finalized", "fields": ["status", "notes"], "count": 3, "ok": True, "score": 0.5,
    })
    assert clean == {"status": "finalized", "fields": ["status", "notes"], "count": 3, "ok": True, "score": 0.5}


def test_sanitize_bounds_size_and_depth():
    clean = audit.sanitize({
        "long": "x" * 500,
        "items": list(range(30)),
        "nested": {"a": {"b": {"c": 1}}, "password": "p"},
    })
    assert len(clean["long"]) == audit.MAX_STRING and clean["long"].endswith("…")
    assert clean["items"][:20] == list(range(20)) and clean["items"][-1] == "…+10 more"
    assert clean["nested"] == {"a": {"b": "[nested]"}}


def test_changed_fields_returns_names_only():
    class Obj:
        status = "active"
        section = "Rosal"
        notes = "private note"

    assert audit.changed_fields(Obj(), {"status": "inactive", "section": "Rosal", "notes": "new private"}) == [
        "notes", "status"]


# --- Immutability ------------------------------------------------------------------------------


def test_orm_cannot_update_or_delete(db_session, coordinator):
    row = audit.record(db_session, user=coordinator, action="test.event", category="change",
                       summary="Test", commit=True)
    row.summary = "changed"
    with pytest.raises(AuditImmutableError):
        db_session.commit()
    db_session.rollback()
    db_session.delete(row)
    with pytest.raises(AuditImmutableError):
        db_session.commit()
    db_session.rollback()
    assert rows(db_session)[0].summary == "Test"


def test_database_trigger_blocks_raw_update_and_delete(db_session, coordinator):
    audit.record(db_session, user=coordinator, action="test.event", category="change", summary="Test", commit=True)
    for sql in ("UPDATE audit_logs SET summary = 'tampered'", "DELETE FROM audit_logs"):
        with pytest.raises(DBAPIError, match="append-only"):
            db_session.execute(text(sql))
        db_session.rollback()
    assert db_session.scalar(select(func.count()).select_from(AuditLog)) == 1
    assert rows(db_session)[0].summary == "Test"


@pytest.mark.skipif(not os.environ.get("TEST_PG_URL"), reason="set TEST_PG_URL to a migrated PostgreSQL database")
def test_postgres_trigger_blocks_update_delete_truncate():
    from sqlalchemy import create_engine

    engine = create_engine(os.environ["TEST_PG_URL"])
    for sql in ("UPDATE audit_logs SET summary = 'x' WHERE id = (SELECT max(id) FROM audit_logs)",
                "DELETE FROM audit_logs WHERE id = (SELECT max(id) FROM audit_logs)",
                "TRUNCATE audit_logs"):
        with engine.connect() as conn:
            trans = conn.begin()
            conn.execute(text("INSERT INTO audit_logs (actor_name, category, action, summary, details) "
                              "VALUES ('pg-test', 'change', 'test.event', 'PG trigger test', '{}')"))
            with pytest.raises(DBAPIError, match="append-only"):
                conn.execute(text(sql))
            trans.rollback()
    engine.dispose()


# --- Auth and accounts -------------------------------------------------------------------------


def test_login_success_failure_and_logout_are_logged(client, db_session, make_user, login):
    teacher = make_user(Role.TEACHER, email="t.audit@example.test")
    headers = login(teacher)
    ok = one(db_session, "auth.login")
    assert ok.actor_user_id == teacher.id and ok.category == "auth" and ok.entity_id == teacher.id
    assert ok.request_id and ok.user_agent

    wrong = client.post("/api/auth/login", json={"email": teacher.email, "password": "wrong-password-1"})
    unknown = client.post("/api/auth/login", json={"email": "nobody@example.test", "password": "wrong-password-1"})
    # The response does not reveal whether the account exists.
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()
    failed = rows(db_session, action="auth.login_failed")
    assert [f.details["email"] for f in failed] == ["t.audit@example.test", "nobody@example.test"]
    assert failed[0].entity_id == teacher.id and failed[1].entity_id is None
    assert failed[0].actor_user_id is None and failed[0].actor_name == "anonymous"

    assert client.post("/api/auth/logout", headers=headers).status_code == 204
    assert one(db_session, "auth.logout").actor_user_id == teacher.id
    r = client.post("/api/auth/change-password", headers=headers,
                    json={"current_password": DEFAULT_PASSWORD, "new_password": "brand-new-password-9"})
    assert r.status_code == 200, r.text
    assert one(db_session, "auth.password_changed")
    assert_clean(db_session, DEFAULT_PASSWORD, "wrong-password-1", "brand-new-password-9",
                 headers["Authorization"].split()[1], r.json()["access_token"])


def test_admin_user_changes_are_logged_without_values(client, db_session, make_user, login):
    admin = make_user(Role.SYSTEM_ADMIN)
    headers = login(admin)
    created = client.post("/api/users", headers=headers, json={
        "name": "New Teacher", "email": "new.teacher@example.test", "role": "teacher", "password": "initial-pass-123"})
    assert created.status_code == 201, created.text
    uid = created.json()["id"]
    assert one(db_session, "user.create").details == {"role": "teacher", "status": "active"}

    r = client.patch(f"/api/users/{uid}", headers=headers, json={"role": "school_head", "status": "inactive",
                                                                   "password": "reset-pass-456"})
    assert r.status_code == 200, r.text
    upd = one(db_session, "user.update")
    assert upd.category == "admin" and upd.entity_id == uid
    assert upd.details["fields"] == ["role", "status"]
    assert upd.details["role"] == {"from": "teacher", "to": "school_head"}
    assert one(db_session, "user.password_reset").entity_id == uid
    assert_clean(db_session, "initial-pass-123", "reset-pass-456")


# --- Learners, documents, OCR, extraction ---------------------------------------------------------


def test_learner_view_and_update(client, db_session, coord_headers, make_learner):
    learner = make_learner()
    assert one(db_session, "learner.create").learner_id == learner["id"]
    # The plain record fetch and lists are not logged; opening the profile (summary) is.
    client.get(f"/api/learners/{learner['id']}", headers=coord_headers)
    client.get("/api/learners", headers=coord_headers)
    assert rows(db_session, action="learner.view") == []
    client.get(f"/api/learners/{learner['id']}/summary", headers=coord_headers)
    view = one(db_session, "learner.view")
    assert view.category == "access" and view.learner_id == learner["id"]
    # The page re-fetches the summary after each change; repeats within 5 minutes are not re-logged.
    client.get(f"/api/learners/{learner['id']}/summary", headers=coord_headers)
    assert len(rows(db_session, action="learner.view")) == 1

    client.patch(f"/api/learners/{learner['id']}", headers=coord_headers,
                 json={"section": "Sampaguita", "first_name": "Rosalinda"})
    upd = one(db_session, "learner.update")
    assert upd.details == {"fields": ["first_name", "section"]}
    assert_clean(db_session, "Rosalinda", "Sampaguita", "Villanueva")


def test_document_ocr_and_extraction_are_logged(client, db_session, coord_headers, with_document):
    learner, aid = with_document
    lid = learner["id"]
    upload = one(db_session, "document.upload")
    assert upload.learner_id == lid and upload.details["extension"] == "pdf"
    assert upload.details["mime_type"] == "application/pdf" and len(upload.details["checksum_prefix"]) == 12
    assert one(db_session, "ocr.process").entity_id == aid

    client.get(f"/api/assessments/{aid}/document", headers=coord_headers)
    client.get(f"/api/assessments/{aid}/document?download=true", headers=coord_headers)
    assert one(db_session, "document.view").category == "access"
    assert one(db_session, "document.download").entity_id == aid

    client.get(f"/api/assessments/{aid}/ocr", headers=coord_headers)
    assert one(db_session, "ocr.view").details["page_count"] >= 1
    secret_text = "The learner's private reviewed OCR sentence about home life."
    r = client.put(f"/api/assessments/{aid}/ocr/pages/1", headers=coord_headers, json={"reviewed_text": secret_text})
    assert r.status_code == 200, r.text
    assert one(db_session, "ocr.page_edit").details == {"assessment_id": None, "page_number": 1, "cleared": False} \
        or one(db_session, "ocr.page_edit").details["page_number"] == 1

    r = client.patch(f"/api/assessments/{aid}/status", headers=coord_headers, json={"status": "finalized"})
    assert r.status_code == 200, r.text
    assert one(db_session, "assessment.status").details["status"]["to"] == "finalized"
    version = client.post(f"/api/assessments/{aid}/extractions", headers=coord_headers).json()
    assert one(db_session, "extraction.run").details["finding_count"] == len(version["findings"])
    r = client.post(f"/api/extractions/{version['id']}/approve", headers=coord_headers)
    assert r.status_code == 200, r.text
    approve = one(db_session, "extraction.approve")
    assert approve.category == "approval" and approve.learner_id == lid and approve.entity_id == version["id"]

    page_texts = [line for page in FORMAL_REPORT_PAGES for line in page if len(line) > 25]
    finding_texts = [f["text"] for f in version["findings"]]
    assert_clean(db_session, secret_text, "Rosa_Villanueva", *page_texts[:10], *finding_texts)


def test_failed_change_leaves_no_audit_row(client, db_session, coord_headers, active):
    learner, iep = active(code="ATOM-1")
    before = len(rows(db_session))
    r = client.patch(f"/api/ieps/{iep['id']}", headers=coord_headers, json={"accommodations": "Changed"})
    assert r.status_code == 409
    assert len(rows(db_session)) == before


# --- Matching, IEP, ILAW, progress, evaluations ------------------------------------------------------


def test_iep_matching_ilaw_and_progress_are_logged(client, db_session, coord_headers, active):
    learner, iep = active(code="FLOW-1")
    lid = learner["id"]
    run = one(db_session, "matching.run")
    assert run.category == "ai" and run.learner_id == lid and run.details["model"]
    accept = one(db_session, "recommendation.accept")
    assert accept.details["edited_fields"] == ["edited_criterion", "edited_target_value"]
    assert one(db_session, "iep.create").learner_id == lid
    assert {"iep.goal_add", "iep.goal_edit", "iep.update"} <= {r.action for r in rows(db_session, learner_id=lid)}
    final = one(db_session, "iep.finalize")
    assert final.category == "approval" and final.entity_id == iep["id"] and final.details["goal_count"] == 3

    r = client.get(f"/api/ieps/{iep['id']}/document", headers=coord_headers)
    assert r.status_code == 200
    assert one(db_session, "iep.download").category == "access"

    entry = log(client, coord_headers, lid).json()
    created = one(db_session, "ilaw.create")
    assert created.entity_id == entry["id"] and created.details["suggestion_count"] == len(entry["alignments"])
    client.post(f"/api/ilaw-links/{entry['alignments'][0]['id']}/confirm", headers=coord_headers)
    link = one(db_session, "ilaw.link_confirm")
    assert link.category == "ai" and link.details["status"] == "confirmed"

    math = iep["goals"][0]
    r = client.post(f"/api/learners/{lid}/progress", headers=coord_headers, json={
        "evidence_type": "probe", "iep_goal_id": math["id"], "value": 47, "recorded_on": "2025-10-01",
        "note": "Private progress note about the family."})
    assert r.status_code == 201, r.text
    prog = one(db_session, "progress.create")
    assert prog.details["evidence_type"] == "probe" and prog.details["iep_goal_id"] == math["id"]
    assert "value" not in prog.details

    r = client.post(f"/api/ieps/{iep['id']}/amend", headers=coord_headers,
                    json={"reason": "Annual review moved the motor goal to a higher target."})
    assert r.status_code == 201, r.text
    amend = one(db_session, "iep.amend")
    assert amend.details["amends_iep_id"] == iep["id"] and amend.details["reason_length"] > 10

    assert_clean(db_session, "Private progress note", "Annual review moved", "Solved 6 of 10 with help",
                 "Has difficulty with subtraction", "Extra time.", "Solves 3 of 10", "across 3 sessions",
                 "greet and invite a classmate")


def test_evaluation_ai_decisions_are_logged(client, db_session, coord_headers, setup, ai_on):
    learner, _ = setup
    lid = learner["id"]
    pkg = preview(client, coord_headers, lid)
    pv = one(db_session, "evaluation.preview")
    assert pv.category == "access" and pv.details["evidence_hash"] == pkg["evidence_hash"]
    assert pv.details["evidence_count"] == pkg["evidence_count"]

    use_model(FakeModel(lambda p: good_draft(p)))
    r = client.post(f"/api/learners/{lid}/evaluations/generate", headers=coord_headers,
                    json={"evidence_hash": pkg["evidence_hash"]})
    assert r.status_code == 201, r.text
    evaluation = r.json()
    gen = one(db_session, "evaluation.ai_generate")
    assert gen.category == "ai" and gen.entity_id == evaluation["id"]
    assert gen.details["outcome"] == "ai_draft"
    assert gen.details["model"] == "gpt-test-model-2026" and gen.details["prompt_version"]
    assert gen.details["evidence_hash"] == pkg["evidence_hash"]

    content = evaluation["content"]
    content["summary"] = "Edited private summary of the learner's year."
    assert client.patch(f"/api/evaluations/{evaluation['id']}", headers=coord_headers, json=content).status_code == 200
    assert one(db_session, "evaluation.update").details == {"sections": ["summary"]}
    r = client.post(f"/api/evaluations/{evaluation['id']}/finalize", headers=coord_headers)
    assert r.status_code == 200, r.text
    fin = one(db_session, "evaluation.finalize")
    assert fin.category == "approval" and fin.details["source"] == "ai"

    narratives = [g["narrative"] for g in evaluation["content"]["goals"]]
    assert_clean(db_session, "sk-test-not-real", "Edited private summary", "made steady progress",
                 "helped a classmate", "0917 123 4567", "ana@example.com", *narratives)


def test_evaluation_fallback_reason_is_logged(client, db_session, coord_headers, setup, ai_on):
    learner, _ = setup
    pkg = preview(client, coord_headers, learner["id"])

    def unavailable(_):
        raise AiUnavailable("OpenAI rate limit or quota reached. Try again later.")

    use_model(FakeModel(unavailable))
    r = client.post(f"/api/learners/{learner['id']}/evaluations/generate", headers=coord_headers,
                    json={"evidence_hash": pkg["evidence_hash"]})
    assert r.status_code == 201, r.text
    gen = one(db_session, "evaluation.ai_generate")
    assert gen.details["outcome"] == "fallback" and gen.details["fallback_code"] == "ai_unavailable"
    assert "rate limit" in gen.details["error_message"]
    assert "model" not in gen.details


# --- App log redaction ---------------------------------------------------------------------------


def test_redact_masks_tokens_keys_and_passwords():
    line = redact("Authorization: Bearer abc.def-123 key sk-abcdefghijklmnop password=hunter2 "
                  "postgresql+psycopg://gabay:dbpass@localhost/gabay eyJhbGciOi.eyJzdWIiOi.c2lnbmF0dXJl")
    for secret in ("abc.def-123", "sk-abcdefghijklmnop", "hunter2", "dbpass", "eyJhbGciOi"):
        assert secret not in line
    assert "postgresql+psycopg://gabay:[REDACTED]@localhost" in line


def test_log_records_are_redacted(caplog):
    with caplog.at_level(logging.WARNING):
        logging.getLogger("gabay.test").warning("Upstream said %s", "api_key=sk-livekey1234567890 Bearer tok.en")
    message = caplog.records[-1].getMessage()
    assert "sk-livekey1234567890" not in message and "tok.en" not in message
    assert "[REDACTED]" in message


# --- Viewer, export and history ------------------------------------------------------------------


@pytest.fixture
def people(make_user, login, coordinator, coord_headers):
    admin = make_user(Role.SYSTEM_ADMIN)
    teacher = make_user(Role.TEACHER)
    other_teacher = make_user(Role.TEACHER)
    head = make_user(Role.SCHOOL_HEAD)
    return {
        "admin": (admin, login(admin)), "coordinator": (coordinator, coord_headers),
        "teacher": (teacher, login(teacher)), "other": (other_teacher, login(other_teacher)),
        "head": (head, login(head)),
    }


def test_viewer_roles(client, db_session, people, make_learner):
    learner = make_learner()
    client.get(f"/api/learners/{learner['id']}/summary", headers=people["coordinator"][1])

    admin = client.get("/api/audit?limit=200", headers=people["admin"][1])
    assert admin.status_code == 200
    admin_actions = {i["action"] for i in admin.json()["items"]}
    assert {"auth.login", "learner.create", "learner.view"} <= admin_actions
    row = next(i for i in admin.json()["items"] if i["action"] == "learner.view")
    assert row["learner_id"] == learner["id"] and row["ip_address"]

    coord = client.get("/api/audit?limit=200", headers=people["coordinator"][1]).json()
    coord_categories = {i["category"] for i in coord["items"]}
    assert "auth" not in coord_categories and "admin" not in coord_categories
    assert {"learner.create", "learner.view"} <= {i["action"] for i in coord["items"]}
    # Even an explicit filter can't reveal sign-in events to the Coordinator.
    assert client.get("/api/audit?category=auth", headers=people["coordinator"][1]).json()["total"] == 0

    for role in ("teacher", "head"):
        assert client.get("/api/audit", headers=people[role][1]).status_code == 403
        assert client.get("/api/audit/export.csv", headers=people[role][1]).status_code == 403

    filtered = client.get(f"/api/audit?learner_id={learner['id']}&action=learner.view",
                          headers=people["admin"][1]).json()
    assert filtered["total"] == 1
    assert client.get("/api/audit?q=opened learner", headers=people["admin"][1]).json()["total"] == 1
    opts = client.get("/api/audit/options", headers=people["coordinator"][1]).json()
    assert "auth" not in opts["categories"] and "learner.view" in opts["actions"]
    bad = client.get("/api/audit?from=2026-02-02&to=2026-02-01", headers=people["admin"][1])
    assert bad.status_code == 422


def test_administrator_sees_learner_ids_not_names(client, db_session, people, make_learner):
    """Learner pages are closed to the Administrator, so the log names no learner for that role."""
    learner = make_learner()
    client.get(f"/api/learners/{learner['id']}/summary", headers=people["coordinator"][1])
    url = f"learner_id={learner['id']}&action=learner.view"

    def listed(role):
        return client.get(f"/api/audit?{url}", headers=people[role][1]).json()["items"][0]

    def exported(role):
        r = client.get(f"/api/audit/export.csv?{url}", headers=people[role][1])
        return list(csv.DictReader(io.StringIO(r.text)))[0]

    admin = listed("admin")
    assert admin["learner_id"] == learner["id"]
    assert admin["learner_name"] is None and admin["learner_code"] is None
    coord = listed("coordinator")
    assert coord["learner_code"] == learner["learner_code"] and coord["learner_name"] == "Rosa Villanueva1"

    assert exported("admin")["learner"] == f"a learner (ID {learner['id']})"
    row = exported("coordinator")
    assert row["learner"] == f"Rosa Villanueva1 ({learner['learner_code']})"
    assert row["learner_id"] == str(learner["id"])
    assert "Villanueva" not in client.get(f"/api/audit/export.csv?{url}", headers=people["admin"][1]).text


def test_date_filters_use_school_days(client, db_session, people):
    """An entry at 7:30 AM in Manila (23:30 UTC the day before) belongs to the school's day."""
    db_session.add(AuditLog(occurred_at=datetime(2026, 2, 2, 23, 30, tzinfo=UTC), actor_name="Early Bird",
                            category=AuditCategory.ADMIN.value, action="test.early", summary="Early entry", details={}))
    db_session.commit()
    headers = people["admin"][1]

    def found(day: str) -> bool:
        return client.get(f"/api/audit?from={day}&to={day}&action=test.early", headers=headers).json()["total"] == 1

    assert found("2026-02-03")
    assert not found("2026-02-02")


def test_audit_has_no_update_or_delete_route(client, db_session, people):
    headers = people["admin"][1]
    row_id = rows(db_session)[0].id
    for method in ("put", "patch", "delete"):
        response = getattr(client, method)(f"/api/audit/{row_id}", headers=headers)
        assert response.status_code in (404, 405)


def test_csv_export_is_audited_and_safe(client, db_session, people, coordinator):
    audit.record(db_session, user=coordinator, action="test.event", category="change",
                 summary="=HYPERLINK(\"http://evil\")", commit=True)
    r = client.get("/api/audit/export.csv?action=test.event", headers=people["admin"][1])
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    lines = r.text.strip().splitlines()
    assert lines[0].startswith("id,occurred_at,actor_user_id")
    assert "'=HYPERLINK" in lines[1]
    export = one(db_session, "audit.export")
    assert export.details == {"filters": {"action": "test.event"}, "rows": 1}


def test_history_follows_record_visibility(client, db_session, people, make_learner, with_document):
    learner = make_learner()
    lid = learner["id"]
    teacher, t_headers = people["teacher"]
    db_session.add(LearnerAssignment(learner_id=lid, user_id=teacher.id, school_year="2025-2026"))
    db_session.commit()
    client.get(f"/api/learners/{lid}/summary", headers=t_headers)

    own = client.get(f"/api/audit/history?entity_type=learner&entity_id={lid}", headers=t_headers)
    assert own.status_code == 200
    items = own.json()["items"]
    assert {"learner.create", "learner.view"} <= {i["action"] for i in items}
    assert "ip_address" not in items[0] and "user_agent" not in items[0]

    assert client.get(f"/api/audit/history?entity_type=learner&entity_id={lid}",
                      headers=people["other"][1]).status_code == 404
    assert client.get(f"/api/audit/history?entity_type=learner&entity_id={lid}",
                      headers=people["head"][1]).status_code == 200
    assert client.get(f"/api/audit/history?entity_type=user&entity_id={teacher.id}",
                      headers=people["coordinator"][1]).status_code == 403
    admin_user = client.get(f"/api/audit/history?entity_type=user&entity_id={teacher.id}", headers=people["admin"][1])
    assert {"auth.login"} <= {i["action"] for i in admin_user.json()["items"]}
    assert client.get("/api/audit/history?entity_type=bogus&entity_id=1", headers=t_headers).status_code == 422

    _, aid = with_document
    doc_history = client.get(f"/api/audit/history?entity_type=assessment&entity_id={aid}",
                             headers=people["coordinator"][1]).json()
    assert {"assessment.create", "document.upload", "ocr.process"} <= {i["action"] for i in doc_history["items"]}
    assert client.get(f"/api/audit/history?entity_type=assessment&entity_id={aid}",
                      headers=people["other"][1]).status_code == 404


# --- Security headers ---------------------------------------------------------------------------


def test_security_headers(client, db_session, coord_headers, with_document):
    r = client.get("/api/health")
    assert r.headers["X-Content-Type-Options"] == "nosniff"
    assert r.headers["X-Frame-Options"] == "DENY"
    assert r.headers["Referrer-Policy"] == "no-referrer"
    assert r.headers["Cache-Control"] == "no-store"
    assert len(r.headers["X-Request-ID"]) == 36

    _, aid = with_document
    signed = client.get(f"/api/assessments/{aid}/document", headers=coord_headers)
    assert one(db_session, "document.view").request_id == signed.headers["X-Request-ID"]
    url = signed.json()["url"].replace("http://testserver", "")
    file_response = client.get(url)
    assert file_response.status_code == 200
    assert "X-Frame-Options" not in file_response.headers
    assert get_settings().frontend_origin in file_response.headers["Content-Security-Policy"]


# --- Document backup script ------------------------------------------------------------------------


def test_document_export_and_restore(db_session, storage, with_document, tmp_path, monkeypatch, capsys):
    import zipfile

    from app.db import session as session_module
    from app.models.assessment import Document
    from app.scripts import export_documents

    monkeypatch.setattr(session_module, "SessionLocal", sessionmaker(bind=db_session.get_bind()))
    monkeypatch.setattr(export_documents, "get_storage", lambda: storage)
    doc = db_session.scalar(select(Document))
    out = tmp_path / "docs.zip"
    assert export_documents.export(str(out)) == 0
    with zipfile.ZipFile(out) as zf:
        manifest = zf.read("manifest.csv").decode()
        assert doc.storage_key in zf.namelist()
    assert ",ok" in manifest and "Rosa_Villanueva" not in manifest  # no file names

    storage.delete(doc.storage_key)
    assert export_documents.restore(str(out)) == 0
    assert "restored 1 documents" in capsys.readouterr().out
    assert storage.get(doc.storage_key)
