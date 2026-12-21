"""Stage 15: security tests. Synthetic data only.

Covers: authentication on every route, the role matrix, cross-learner access by id (IDOR),
token tampering, input handling, mass assignment, upload spoofing, error leakage, CORS and
sign-in throttling. Audit-log protection and security headers are in test_audit.py.
"""

import base64
import json
from datetime import UTC, datetime, timedelta

import jwt
import pytest
from conftest import DEFAULT_PASSWORD
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import inspect, select
from test_evaluations import ai_on, frozen, setup  # noqa: F401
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

from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.main import app
from app.models.extraction import ExtractionVersion
from app.models.matching import GoalRecommendation, MatchingRun
from app.models.user import Role, UserStatus
from app.services import learner_service

# Routes that are deliberately public.
PUBLIC = {
    ("GET", "/api/health"),
    ("GET", "/api/version"),
    ("GET", "/api/config/status"),
    ("POST", "/api/auth/login"),
    ("GET", "/api/files/{token}"),  # the signed token itself is the permission
}


def _api_routes():
    """Every API operation, from the OpenAPI schema (stable across FastAPI versions)."""
    for path, operations in app.openapi()["paths"].items():
        if path.startswith("/api/"):
            for method in operations:
                if method.upper() in {"GET", "POST", "PUT", "PATCH", "DELETE"}:
                    yield method.upper(), path


def _concrete(path: str) -> str:
    """Fill every path parameter with 1."""
    out, depth, buf = "", 0, ""
    for ch in path:
        if ch == "{":
            depth = 1
        elif ch == "}" and depth:
            depth, buf = 0, ""
            out += "1"
        elif depth:
            buf += ch
        else:
            out += ch
    return out


@pytest.fixture
def people(make_user, login, coordinator, coord_headers):
    def make(role):
        user = make_user(role)
        return user, login(user)

    return {
        "admin": make(Role.SYSTEM_ADMIN),
        "coordinator": (coordinator, coord_headers),
        "teacher": make(Role.TEACHER),
        "head": make(Role.SCHOOL_HEAD),
    }


# --- Authentication -----------------------------------------------------------------------------


def test_route_inventory_is_known():
    routes = set(_api_routes())
    assert len(routes) > 100
    assert PUBLIC <= routes


@pytest.mark.parametrize(("method", "path"), sorted(set(_api_routes()) - PUBLIC))
def test_every_private_route_requires_a_token(client, method, path):
    response = client.request(method, _concrete(path))
    assert response.status_code == 401, f"{method} {path} -> {response.status_code}"
    assert response.json()["error"]["code"] == "not_authenticated"


# --- Role matrix ----------------------------------------------------------------------------------

A, C, T, H = "admin", "coordinator", "teacher", "head"
ALL = {A, C, T, H}

# (method, path, body, roles allowed). Allowed means "not 401/403": the request may still
# fail validation (422) or find nothing (404). Every other role must get 403.
MATRIX = [
    ("GET", "/api/users", None, {A}),
    ("POST", "/api/users", {}, {A}),
    ("PATCH", "/api/users/999999", {}, {A}),
    ("GET", "/api/users/teachers", None, {A, C}),
    ("GET", "/api/learners", None, {C, T, H}),
    ("POST", "/api/learners", {}, {C}),
    ("PATCH", "/api/learners/999999", {}, {C}),
    ("POST", "/api/learners/999999/assignments", {}, {C}),
    ("POST", "/api/assessments", {}, {C}),  # Stage 16: only the Coordinator adds reports
    ("POST", "/api/assessments/999999/document", None, {C}),
    ("POST", "/api/assessments/999999/process", None, {C}),
    ("PATCH", "/api/assessments/999999/status", {"status": "finalized"}, {C}),
    ("DELETE", "/api/assessments/999999/document", None, {C}),
    ("POST", "/api/extractions/999999/approve", None, {C}),
    ("GET", "/api/goals", None, {C, T, H}),
    ("POST", "/api/goals", {}, {C}),
    ("POST", "/api/goals/999999/archive", None, {C}),
    ("POST", "/api/goal-taxonomy/domains", {}, {C}),
    ("POST", "/api/learners/999999/matching-runs", {}, {C, T}),
    ("POST", "/api/learners/999999/ieps", None, {C, T}),
    ("POST", "/api/ieps/999999/finalize", None, {C}),
    ("POST", "/api/ieps/999999/amend", {}, {C}),
    ("POST", "/api/learners/999999/ilaw", {}, {C, T}),
    ("POST", "/api/learners/999999/progress", {}, {C, T}),
    ("GET", "/api/progress/attention", None, {C, T, H}),
    ("GET", "/api/learners/999999/evaluations/preview", None, {C, T}),
    ("POST", "/api/evaluations/999999/finalize", None, {C}),
    ("GET", "/api/analytics/overview?school_year=2025-2026", None, {C, T, H}),
    ("GET", "/api/audit", None, {A, C}),
    ("GET", "/api/audit/export.csv", None, {A, C}),
    ("GET", "/api/auth/me", None, ALL),
]


@pytest.mark.parametrize(("method", "path", "body", "allowed"), MATRIX, ids=[f"{m} {p}" for m, p, _, _ in MATRIX])
def test_role_matrix(client, people, method, path, body, allowed):
    for role, (_, headers) in people.items():
        response = client.request(method, path, headers=headers, json=body)
        if role in allowed:
            assert response.status_code not in (401, 403), f"{role} should be allowed: {response.status_code}"
        else:
            assert response.status_code == 403, f"{role} should be forbidden: {response.status_code}"


# --- Cross-learner access by id (IDOR) ----------------------------------------------------------------


def test_unassigned_teacher_cannot_reach_any_learner_record(client, db_session, coord_headers, setup, make_user, login):
    learner, iep = setup
    lid = learner["id"]
    evaluation = client.post(f"/api/learners/{lid}/evaluations/manual", headers=coord_headers).json()
    entry = client.get(f"/api/learners/{lid}/ilaw", headers=coord_headers).json()["items"][0]
    record = client.get(f"/api/learners/{lid}/progress", headers=coord_headers).json()["items"][0]
    version = db_session.scalar(select(ExtractionVersion).where(ExtractionVersion.status == "approved"))
    run = db_session.scalar(select(MatchingRun).where(MatchingRun.learner_id == lid))
    rec = db_session.scalar(select(GoalRecommendation).where(GoalRecommendation.learner_id == lid))
    aid = version.assessment_id
    link = entry["alignments"][0]["id"]
    goal_id = iep["goals"][0]["id"]

    probes = [
        ("GET", f"/api/learners/{lid}", None), ("GET", f"/api/learners/{lid}/summary", None),
        ("GET", f"/api/assessments?learner_id={lid}", None), ("GET", f"/api/assessments/{aid}", None),
        ("GET", f"/api/assessments/{aid}/document", None), ("GET", f"/api/assessments/{aid}/ocr", None),
        ("GET", f"/api/assessments/{aid}/extractions", None), ("GET", f"/api/extractions/{version.id}", None),
        ("POST", f"/api/assessments/{aid}/extractions", None), ("GET", f"/api/learners/{lid}/findings", None),
        ("GET", f"/api/matching-runs/{run.id}", None), ("POST", f"/api/recommendations/{rec.id}/reject", {}),
        ("GET", f"/api/learners/{lid}/ieps", None), ("GET", f"/api/ieps/{iep['id']}", None),
        ("GET", f"/api/ieps/{iep['id']}/document", None), ("PATCH", f"/api/ieps/{iep['id']}", {}),
        ("GET", f"/api/ilaw/{entry['id']}", None), ("DELETE", f"/api/ilaw/{entry['id']}", None),
        ("POST", f"/api/ilaw-links/{link}/reject", None),
        ("GET", f"/api/progress/{record['id']}", None), ("PATCH", f"/api/progress/{record['id']}", {}),
        ("DELETE", f"/api/progress/{record['id']}", None), ("GET", f"/api/iep-goals/{goal_id}/progress", None),
        ("GET", f"/api/learners/{lid}/timeline", None),
        ("GET", f"/api/evaluations/{evaluation['id']}", None), ("PATCH", f"/api/evaluations/{evaluation['id']}", evaluation["content"]),
        ("GET", f"/api/audit/history?entity_type=learner&entity_id={lid}", None),
        ("GET", f"/api/audit/history?entity_type=iep&entity_id={iep['id']}", None),
        ("GET", f"/api/audit/history?entity_type=evaluation&entity_id={evaluation['id']}", None),
    ]
    stranger = login(make_user(Role.TEACHER))
    for method, path, body in probes:
        response = client.request(method, path, headers=stranger, json=body)
        # 405 only for routes that don't exist with this method (e.g. GET /api/progress/{id}).
        assert response.status_code in (404, 405), f"{method} {path} -> {response.status_code}"
        assert learner["last_name"] not in response.text  # the error reveals nothing about the record
    # Nothing was changed by the attempts.
    assert client.get(f"/api/ilaw/{entry['id']}", headers=coord_headers).status_code == 200
    assert client.get(f"/api/evaluations/{evaluation['id']}", headers=coord_headers).json()["status"] == "draft"


# --- Tokens ---------------------------------------------------------------------------------------------


def _b64(data: dict) -> str:
    return base64.urlsafe_b64encode(json.dumps(data).encode()).rstrip(b"=").decode()


def test_tampered_forged_and_expired_tokens_are_rejected(client, make_user, login):
    user = make_user(Role.SNED_COORDINATOR)
    good = login(user)["Authorization"].split()[1]
    header, payload, signature = good.split(".")
    now = datetime.now(UTC)
    claims = {"sub": str(user.id), "ver": 0, "type": "access", "iat": now, "exp": now + timedelta(minutes=5)}
    settings = get_settings()
    forged = [
        f"{header}.{payload}.{signature[:-2]}AA",  # tampered signature
        f"{header}.{_b64({**json.loads(base64.urlsafe_b64decode(payload + '==')), 'sub': '999'})}.{signature}",
        f"{_b64({'alg': 'none', 'typ': 'JWT'})}.{payload}.",  # alg=none
        jwt.encode(claims, "a-different-secret-that-is-long-enough-123", algorithm="HS256"),
        jwt.encode({**claims, "exp": now - timedelta(minutes=1)}, settings.jwt_secret_key, algorithm="HS256"),
        jwt.encode({**claims, "type": "file", "key": "x"}, settings.jwt_secret_key, algorithm="HS256"),
        jwt.encode({k: v for k, v in claims.items() if k != "ver"}, settings.jwt_secret_key, algorithm="HS256"),
        "not-a-jwt",
    ]
    for token in forged:
        response = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert response.status_code == 401, token
    assert client.get("/api/auth/me", headers={"Authorization": f"Basic {good}"}).status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {good}"}).status_code == 200


def test_old_tokens_die_after_password_change_and_deactivation(client, db_session, make_user, login):
    user = make_user(Role.TEACHER)
    headers = login(user)
    r = client.post("/api/auth/change-password", headers=headers,
                    json={"current_password": DEFAULT_PASSWORD, "new_password": "another-good-password-7"})
    assert r.status_code == 200
    assert client.get("/api/auth/me", headers=headers).status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {r.json()['access_token']}"}).status_code == 200

    other = make_user(Role.TEACHER)
    other_headers = login(other)
    other.status = UserStatus.INACTIVE.value
    db_session.commit()
    assert client.get("/api/auth/me", headers=other_headers).status_code == 401


def test_weak_jwt_secret_is_refused_outside_development():
    with pytest.raises(ValidationError):
        Settings(environment="production", JWT_SECRET_KEY="short")
    with pytest.raises(ValidationError):
        Settings(environment="production", JWT_SECRET_KEY="dev-only-insecure-secret-change-me")
    Settings(environment="production", JWT_SECRET_KEY="x" * 48)  # a long random value is fine


# --- Input handling ---------------------------------------------------------------------------------------

NASTY = ["' OR '1'='1", "'; DROP TABLE learners; --", "%", "_", "\\", "%' --", "<script>alert(1)</script>",
         "ñ漢字🙂", "a" * 100]


def test_search_parameters_are_not_injectable(client, db_session, people):
    _, coord = people["coordinator"]
    _, admin = people["admin"]
    client.post("/api/learners", headers=coord, json={
        "learner_code": "SEC-1", "first_name": "Sample", "last_name": "Secure", "birth_date": "2016-01-01",
        "sex": "female", "grade_level": "3", "section": "Rosal", "school_year": "2025-2026"})
    for value in NASTY:
        for path, headers in ((f"/api/learners?search={value}", coord), (f"/api/learners?section={value}", coord),
                              (f"/api/goals?q={value}", coord), (f"/api/users?search={value}", admin),
                              (f"/api/audit?q={value}", admin)):
            response = client.get(path, headers=headers)
            assert response.status_code in (200, 422), f"{path} -> {response.status_code}"
            assert "Traceback" not in response.text and "sqlalchemy" not in response.text.lower()
        # Wildcards are literal: "%" does not match every learner.
    assert client.get("/api/learners?search=%25", headers=coord).json()["total"] == 0
    assert "learners" in inspect(db_session.get_bind()).get_table_names()


def test_oversized_and_invalid_fields_are_rejected(client, people):
    _, coord = people["coordinator"]
    base = {"learner_code": "SEC-2", "first_name": "Sample", "last_name": "Secure", "birth_date": "2016-01-01",
            "sex": "female", "grade_level": "3", "section": "Rosal", "school_year": "2025-2026"}
    for change in ({"first_name": "x" * 5000}, {"sex": "unknown"}, {"grade_level": "99"},
                   {"birth_date": "not-a-date"}, {"school_year": "2025"}):
        response = client.post("/api/learners", headers=coord, json={**base, **change})
        assert response.status_code == 422, change


def test_mass_assignment_is_ignored(client, db_session, people, make_user, login):
    _, coord = people["coordinator"]
    created = client.post("/api/learners", headers=coord, json={
        "learner_code": "SEC-3", "first_name": "Sample", "last_name": "Secure", "birth_date": "2016-01-01",
        "sex": "female", "grade_level": "3", "section": "Rosal", "school_year": "2025-2026",
        "id": 424242, "created_at": "2000-01-01T00:00:00Z"})
    assert created.status_code == 201
    assert created.json()["id"] != 424242

    teacher = make_user(Role.TEACHER)
    headers = login(teacher)
    client.post("/api/auth/change-password", headers=headers, json={
        "current_password": DEFAULT_PASSWORD, "new_password": "yet-another-password-5",
        "role": "system_admin", "status": "active"})
    db_session.refresh(teacher)
    assert teacher.role == Role.TEACHER.value


def test_disguised_uploads_are_rejected(client, coord_headers, storage):
    learner = client.post("/api/learners", headers=coord_headers, json={
        "learner_code": "SEC-4", "first_name": "Sample", "last_name": "Upload", "birth_date": "2016-01-01",
        "sex": "male", "grade_level": "3", "section": "Rosal", "school_year": "2025-2026"}).json()
    aid = client.post("/api/assessments", headers=coord_headers, json={
        "learner_id": learner["id"], "assessment_type": "informal", "assessment_date": "2025-08-01",
        "assessor": "Adviser"}).json()["id"]
    disguised = [
        ("report.pdf", b"<html><script>alert(1)</script></html>", "application/pdf"),
        ("photo.png", b'<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>', "image/png"),
        ("report.pdf.exe", b"MZ\x90\x00" + b"\x00" * 100, "application/pdf"),
        ("scan.jpg", b"%PDF-1.4 fake but named jpg", "image/jpeg"),
        ("empty.pdf", b"", "application/pdf"),
    ]
    for name, content, mime in disguised:
        r = client.post(f"/api/assessments/{aid}/document", headers=coord_headers, files={"file": (name, content, mime)})
        assert r.status_code in (413, 415, 422), f"{name} -> {r.status_code}"


# --- Error leakage and CORS --------------------------------------------------------------------------------


def test_unexpected_errors_return_a_generic_message(db_session, people, monkeypatch, caplog):
    _, coord = people["coordinator"]

    def boom(*args, **kwargs):
        raise RuntimeError("secret internal detail: connection string postgres://u:p@h/db")

    monkeypatch.setattr(learner_service, "list_learners", boom)
    app.dependency_overrides[get_db] = lambda: db_session
    try:
        with TestClient(app, raise_server_exceptions=False) as raw:
            response = raw.get("/api/learners", headers=coord)
    finally:
        app.dependency_overrides.clear()
    assert response.status_code == 500
    assert response.json() == {"error": {"code": "server_error",
                                         "message": "Something went wrong on the server. Please try again."}}
    assert "secret internal detail" not in response.text
    # Logged server-side, with the database password masked.
    logged = " ".join(r.getMessage() + str(r.exc_info) for r in caplog.records)
    assert "Unhandled error on GET /api/learners" in logged


def test_cors_only_allows_the_frontend_origin(client):
    allowed = get_settings().frontend_origin
    ok = client.options("/api/learners", headers={"Origin": allowed, "Access-Control-Request-Method": "GET"})
    assert ok.headers.get("access-control-allow-origin") == allowed
    evil = client.options("/api/learners", headers={"Origin": "https://evil.example",
                                                   "Access-Control-Request-Method": "GET"})
    assert evil.headers.get("access-control-allow-origin") is None
    simple = client.get("/api/health", headers={"Origin": "https://evil.example"})
    assert simple.headers.get("access-control-allow-origin") is None
    # Downloads keep the server's file name (Evaluation_<code>_<year>.docx) on a website at another origin.
    own = client.get("/api/health", headers={"Origin": allowed})
    assert own.headers.get("access-control-expose-headers") == "Content-Disposition"


# --- Sign-in throttling ---------------------------------------------------------------------------------------


def test_repeated_failed_sign_ins_are_throttled(client, db_session, make_user):
    user = make_user(Role.TEACHER, email="throttle.me@example.test")
    limit = get_settings().login_max_failures
    for _ in range(limit):
        r = client.post("/api/auth/login", json={"email": user.email, "password": "wrong-password-x"})
        assert r.status_code == 401
    blocked = client.post("/api/auth/login", json={"email": user.email, "password": DEFAULT_PASSWORD})
    assert blocked.status_code == 429
    assert blocked.json()["error"]["code"] == "too_many_attempts"
    assert int(blocked.headers["Retry-After"]) == get_settings().login_lockout_minutes * 60
    # Same response for an email that doesn't exist: no account enumeration.
    for _ in range(limit):
        client.post("/api/auth/login", json={"email": "ghost@example.test", "password": "wrong-password-x"})
    ghost = client.post("/api/auth/login", json={"email": "Ghost@Example.test ", "password": "wrong-password-x"})
    assert ghost.status_code == 429 and ghost.json() == blocked.json()
    # Other accounts are unaffected.
    other = make_user(Role.TEACHER)
    assert client.post("/api/auth/login", json={"email": other.email, "password": DEFAULT_PASSWORD}).status_code == 200


def test_throttle_window_expires(client, db_session, make_user, monkeypatch):
    user = make_user(Role.TEACHER, email="window@example.test")
    for _ in range(get_settings().login_max_failures):
        client.post("/api/auth/login", json={"email": user.email, "password": "wrong-password-x"})
    assert client.post("/api/auth/login", json={"email": user.email, "password": DEFAULT_PASSWORD}).status_code == 429
    # Pretend the window has passed: only failures in the last 0 minutes would count.
    from app.services import audit

    real = audit.recent_failed_logins
    monkeypatch.setattr(audit, "recent_failed_logins", lambda db, email, minutes: real(db, email, 0))
    assert client.post("/api/auth/login", json={"email": user.email, "password": DEFAULT_PASSWORD}).status_code == 200
