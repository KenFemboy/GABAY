from datetime import UTC, datetime, timedelta

import jwt
from sqlalchemy import func, select

from app.core.config import get_settings
from app.models.audit import AuditLog
from app.models.user import Role, UserStatus

DEFAULT_PASSWORD = "correct-horse-battery"  # matches conftest


def test_login_returns_token_and_safe_user(client, make_user):
    user = make_user(Role.SNED_COORDINATOR)

    response = client.post(
        "/api/auth/login", json={"email": user.email.upper(), "password": DEFAULT_PASSWORD}
    )

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    assert body["user"]["email"] == user.email
    assert body["user"]["role"] == "sned_coordinator"
    assert "password_hash" not in body["user"]
    assert "password" not in response.text.replace('"must_change_password"', "")


def test_password_is_stored_hashed(make_user):
    user = make_user()
    assert user.password_hash != DEFAULT_PASSWORD
    assert user.password_hash.startswith("$argon2id$")


def test_wrong_password_is_rejected(client, make_user):
    user = make_user()
    response = client.post("/api/auth/login", json={"email": user.email, "password": "wrong-password"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "invalid_credentials"


def test_unknown_email_gets_same_error_as_wrong_password(client):
    response = client.post(
        "/api/auth/login", json={"email": "nobody@example.test", "password": "whatever-123"}
    )
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "invalid_credentials"


def test_inactive_user_cannot_log_in(client, make_user):
    user = make_user(status=UserStatus.INACTIVE)
    response = client.post("/api/auth/login", json={"email": user.email, "password": DEFAULT_PASSWORD})
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "account_inactive"


def test_me_requires_token(client):
    response = client.get("/api/auth/me")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "not_authenticated"


def test_me_rejects_invalid_token(client):
    response = client.get("/api/auth/me", headers={"Authorization": "Bearer not-a-jwt"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "invalid_token"


def test_me_rejects_token_signed_with_other_key(client, make_user):
    user = make_user()
    now = datetime.now(UTC)
    forged = jwt.encode(
        {"sub": str(user.id), "ver": 0, "type": "access", "iat": now, "exp": now + timedelta(minutes=5)},
        "some-other-secret-key-that-is-long-enough",
        algorithm="HS256",
    )
    response = client.get("/api/auth/me", headers={"Authorization": f"Bearer {forged}"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "invalid_token"


def test_me_reports_expired_token(client, make_user):
    user = make_user()
    settings = get_settings()
    past = datetime.now(UTC) - timedelta(hours=2)
    expired = jwt.encode(
        {"sub": str(user.id), "ver": 0, "type": "access", "iat": past, "exp": past + timedelta(minutes=1)},
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
    response = client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired}"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "token_expired"


def test_me_returns_current_user(client, make_user, login):
    user = make_user(Role.SCHOOL_HEAD)
    response = client.get("/api/auth/me", headers=login(user))
    assert response.status_code == 200
    assert response.json()["id"] == user.id
    assert response.json()["role"] == "school_head"


def test_deactivated_user_token_stops_working(client, make_user, login, db_session):
    user = make_user()
    headers = login(user)
    user.status = UserStatus.INACTIVE.value
    db_session.commit()

    response = client.get("/api/auth/me", headers=headers)
    assert response.status_code == 401


def test_change_password_flow(client, make_user, login):
    user = make_user()
    headers = login(user)

    bad = client.post(
        "/api/auth/change-password",
        headers=headers,
        json={"current_password": "wrong-password", "new_password": "a-brand-new-password-4"},
    )
    assert bad.status_code == 400
    assert bad.json()["error"]["code"] == "invalid_current_password"

    short = client.post(
        "/api/auth/change-password",
        headers=headers,
        json={"current_password": DEFAULT_PASSWORD, "new_password": "short"},
    )
    assert short.status_code == 422
    assert short.json()["error"]["details"][0]["field"] == "new_password"

    ok = client.post(
        "/api/auth/change-password",
        headers=headers,
        json={"current_password": DEFAULT_PASSWORD, "new_password": "a-brand-new-password-4"},
    )
    assert ok.status_code == 200, ok.text
    body = ok.json()
    assert body["access_token"] and body["expires_in"] > 0 and body["user"]["id"] == user.id

    # Other devices are signed out: the old token is refused. This device stays signed in with the new one.
    assert client.get("/api/auth/me", headers=headers).status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"}).status_code == 200
    old = client.post("/api/auth/login", json={"email": user.email, "password": DEFAULT_PASSWORD})
    assert old.status_code == 401
    new = client.post("/api/auth/login", json={"email": user.email, "password": "a-brand-new-password-4"})
    assert new.status_code == 200


def test_new_passwords_need_a_number_everywhere(client, make_user, login):
    """The website's checklist says "Has a number"; the server checks it too (change, create, reset)."""
    user = make_user()
    no_number = "no-number-in-here"
    changed = client.post("/api/auth/change-password", headers=login(user),
                          json={"current_password": DEFAULT_PASSWORD, "new_password": no_number})
    assert changed.status_code == 422
    assert changed.json()["error"]["details"][0]["message"].endswith("Password must have a number.")

    admin = make_user(email="admin@example.com", role=Role.SYSTEM_ADMIN)
    headers = login(admin)
    created = client.post("/api/users", headers=headers,
                          json={"name": "No Number", "email": "nn@example.com", "password": no_number, "role": "teacher"})
    assert created.status_code == 422
    reset = client.patch(f"/api/users/{user.id}", headers=headers, json={"password": no_number})
    assert reset.status_code == 422
    assert client.patch(f"/api/users/{user.id}", headers=headers, json={"password": "has-a-number-7"}).status_code == 200


def test_logout_requires_auth_and_succeeds(client, make_user, login):
    user = make_user()
    assert client.post("/api/auth/logout").status_code == 401
    assert client.post("/api/auth/logout", headers=login(user)).status_code == 204


# --- Stay signed in ----------------------------------------------------------


def test_refresh_gives_a_new_token_that_lasts_longer(client, make_user, db_session):
    user = make_user(Role.TEACHER)
    settings = get_settings()
    now = datetime.now(UTC)
    old = jwt.encode(
        {"sub": str(user.id), "ver": 0, "type": "access", "iat": now - timedelta(minutes=58), "exp": now + timedelta(minutes=2)},
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
    response = client.post("/api/auth/refresh", headers={"Authorization": f"Bearer {old}"})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["user"]["id"] == user.id
    assert body["expires_in"] == settings.access_token_expire_minutes * 60
    claims = jwt.decode(body["access_token"], settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
    assert claims["exp"] > (now + timedelta(minutes=2)).timestamp()
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"}).status_code == 200
    row = db_session.scalar(select(AuditLog).where(AuditLog.action == "auth.refresh"))
    assert (row.actor_user_id, row.category) == (user.id, "auth")


def test_refresh_never_revives_an_ended_session(client, make_user, login, db_session):
    user = make_user()
    settings = get_settings()
    past = datetime.now(UTC) - timedelta(hours=2)
    expired = jwt.encode(
        {"sub": str(user.id), "ver": 0, "type": "access", "iat": past, "exp": past + timedelta(minutes=1)},
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
    cases = [({}, "not_authenticated"), ({"Authorization": f"Bearer {expired}"}, "token_expired"),
             ({"Authorization": "Bearer not-a-token"}, "invalid_token")]
    for headers, code in cases:
        response = client.post("/api/auth/refresh", headers=headers)
        assert (response.status_code, response.json()["error"]["code"]) == (401, code)

    headers = login(user)
    user.token_version += 1  # what changing the password does
    db_session.commit()
    assert client.post("/api/auth/refresh", headers=headers).json()["error"]["code"] == "invalid_token"

    headers = login(user)
    user.status = UserStatus.INACTIVE.value
    db_session.commit()
    assert client.post("/api/auth/refresh", headers=headers).json()["error"]["code"] == "account_inactive"
    assert db_session.scalar(select(func.count(AuditLog.id)).where(AuditLog.action == "auth.refresh")) == 0
