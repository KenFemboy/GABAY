import pytest

from app.models.user import Role, UserStatus


@pytest.mark.parametrize("role", [Role.TEACHER, Role.SNED_COORDINATOR, Role.SCHOOL_HEAD])
def test_non_admin_roles_cannot_manage_users(client, make_user, login, role):
    headers = login(make_user(role))

    assert client.get("/api/users", headers=headers).status_code == 403
    response = client.post(
        "/api/users",
        headers=headers,
        json={"name": "X", "email": "x@example.test", "password": "long-enough-pw-1", "role": "teacher"},
    )
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"


def test_users_endpoints_require_authentication(client):
    assert client.get("/api/users").status_code == 401


def test_admin_can_create_list_and_update_users(client, make_user, login):
    admin = make_user(Role.SYSTEM_ADMIN)
    headers = login(admin)

    created = client.post(
        "/api/users",
        headers=headers,
        json={
            "name": "  Maria Santos ",
            "email": "Maria.Santos@Example.test",
            "password": "initial-password-2",
            "role": "teacher",
        },
    )
    assert created.status_code == 201, created.text
    new_user = created.json()
    assert new_user["name"] == "Maria Santos"
    assert new_user["email"] == "maria.santos@example.test"
    assert new_user["status"] == "active"
    assert "password_hash" not in new_user

    listing = client.get("/api/users", headers=headers, params={"search": "maria"})
    assert listing.status_code == 200
    assert listing.json()["total"] == 1

    by_role = client.get("/api/users", headers=headers, params={"role": "system_admin"})
    assert [u["id"] for u in by_role.json()["items"]] == [admin.id]

    updated = client.patch(
        f"/api/users/{new_user['id']}",
        headers=headers,
        json={"role": "sned_coordinator", "status": "inactive"},
    )
    assert updated.status_code == 200
    assert updated.json()["role"] == "sned_coordinator"
    assert updated.json()["status"] == "inactive"


def test_duplicate_email_is_rejected(client, make_user, login):
    admin = make_user(Role.SYSTEM_ADMIN)
    existing = make_user(Role.TEACHER)
    response = client.post(
        "/api/users",
        headers=login(admin),
        json={"name": "Dup", "email": existing.email.upper(), "password": "long-enough-pw-1", "role": "teacher"},
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "email_taken"


def test_invalid_role_is_rejected(client, make_user, login):
    admin = make_user(Role.SYSTEM_ADMIN)
    response = client.post(
        "/api/users",
        headers=login(admin),
        json={"name": "Bad", "email": "bad@example.test", "password": "long-enough-pw-1", "role": "superuser"},
    )
    assert response.status_code == 422


def test_admin_cannot_demote_or_deactivate_self(client, make_user, login):
    admin = make_user(Role.SYSTEM_ADMIN)
    headers = login(admin)

    demote = client.patch(f"/api/users/{admin.id}", headers=headers, json={"role": "teacher"})
    assert demote.status_code == 400
    assert demote.json()["error"]["code"] == "cannot_change_own_role"

    deactivate = client.patch(f"/api/users/{admin.id}", headers=headers, json={"status": "inactive"})
    assert deactivate.status_code == 400


def test_admin_password_reset_invalidates_user_sessions(client, make_user, login):
    admin = make_user(Role.SYSTEM_ADMIN)
    teacher = make_user(Role.TEACHER)
    teacher_headers = login(teacher)

    response = client.patch(
        f"/api/users/{teacher.id}", headers=login(admin), json={"password": "reset-password-123"}
    )
    assert response.status_code == 200
    assert client.get("/api/auth/me", headers=teacher_headers).status_code == 401


def test_deactivated_user_cannot_log_in_after_admin_change(client, make_user, login):
    admin = make_user(Role.SYSTEM_ADMIN)
    teacher = make_user(Role.TEACHER)
    client.patch(f"/api/users/{teacher.id}", headers=login(admin), json={"status": UserStatus.INACTIVE})
    response = client.post(
        "/api/auth/login", json={"email": teacher.email, "password": "correct-horse-battery"}
    )
    assert response.status_code == 403


def test_get_missing_user_returns_404(client, make_user, login):
    admin = make_user(Role.SYSTEM_ADMIN)
    response = client.get("/api/users/99999", headers=login(admin))
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


# --- One-time passwords (missing features, phase 6) -------------------------------------------------


def sign_in(client, email, password):
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return r.json(), {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_server_makes_a_one_time_password_that_must_be_changed(client, make_user, login, db_session):
    from app.models.audit import AuditLog

    admin_headers = login(make_user(Role.SYSTEM_ADMIN))
    r = client.post("/api/users", headers=admin_headers,
                    json={"name": "Lea Cruz", "email": "lea@example.test", "role": "teacher"})
    assert r.status_code == 201, r.text
    created = r.json()
    password = created["one_time_password"]
    assert len(password) == 12 and any(c.isdigit() for c in password) and any(c.isalpha() for c in password)
    assert not set(password) & set("0O1lI")  # easy to read out over the phone
    assert created["must_change_password"] is True
    # Shown once: never again in the account's details.
    assert "one_time_password" not in client.get(f"/api/users/{created['id']}", headers=admin_headers).json()
    entry = db_session.query(AuditLog).filter_by(action="user.create").one()
    assert entry.details["one_time"] is True and password not in str(entry.details)

    data, headers = sign_in(client, "lea@example.test", password)
    assert data["user"]["must_change_password"] is True
    # Until they choose their own, only their own account answers.
    blocked = client.get("/api/home", headers=headers)
    assert blocked.status_code == 403 and blocked.json()["error"]["code"] == "password_change_required"
    assert client.get("/api/notifications", headers=headers).status_code == 403
    assert client.get("/api/auth/me", headers=headers).json()["must_change_password"] is True
    assert client.post("/api/auth/refresh", headers=headers).status_code == 200
    r = client.post("/api/auth/change-password", headers=headers,
                    json={"current_password": password, "new_password": "my-own-password-5"})
    assert r.status_code in (200, 204), r.text

    data, headers = sign_in(client, "lea@example.test", "my-own-password-5")
    assert data["user"]["must_change_password"] is False
    assert client.get("/api/home", headers=headers).status_code == 200


def test_a_typed_password_is_still_possible_and_not_forced(client, make_user, login):
    admin_headers = login(make_user(Role.SYSTEM_ADMIN))
    r = client.post("/api/users", headers=admin_headers, json={
        "name": "Rey Diaz", "email": "rey@example.test", "role": "teacher", "password": "typed-password-8"})
    assert r.status_code == 201
    assert (r.json()["one_time_password"], r.json()["must_change_password"]) == (None, False)
    _, headers = sign_in(client, "rey@example.test", "typed-password-8")
    assert client.get("/api/home", headers=headers).status_code == 200


def test_set_a_new_one_time_password(client, make_user, login):
    admin_headers = login(make_user(Role.SYSTEM_ADMIN))
    teacher = make_user(Role.TEACHER)
    old_headers = login(teacher)
    r = client.post(f"/api/users/{teacher.id}/one-time-password", headers=admin_headers)
    assert r.status_code == 200, r.text
    assert r.json()["user"]["must_change_password"] is True and len(r.json()["one_time_password"]) == 12
    assert client.get("/api/auth/me", headers=old_headers).status_code == 401  # signed out everywhere
    _, headers = sign_in(client, teacher.email, r.json()["one_time_password"])
    assert client.get("/api/learners", headers=headers).json()["error"]["code"] == "password_change_required"
    # A password the Administrator types instead is not forced.
    r = client.patch(f"/api/users/{teacher.id}", headers=admin_headers, json={"password": "typed-again-9"})
    assert r.json()["must_change_password"] is False
    assert client.post("/api/users/9999/one-time-password", headers=admin_headers).status_code == 404
    assert client.post(f"/api/users/{teacher.id}/one-time-password", headers=login(make_user(Role.SNED_COORDINATOR))).status_code == 403
