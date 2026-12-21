"""Authentication and role-based authorization dependencies.

Backend checks here are the real security boundary; the frontend only hides
navigation as a usability layer.
"""

from collections.abc import Callable

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.errors import APIError, forbidden, not_authenticated
from app.core.security import TokenError, decode_access_token
from app.db.session import get_db
from app.models.user import Role, User

_bearer = HTTPBearer(auto_error=False)

# All a user with a one-time password may do until they choose their own.
FIRST_SIGN_IN_PATHS = frozenset({"/api/auth/me", "/api/auth/change-password", "/api/auth/logout", "/api/auth/refresh"})


def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise not_authenticated()

    try:
        payload = decode_access_token(credentials.credentials)
    except TokenError as exc:
        message = (
            "Your session has expired. Please sign in again."
            if exc.code == "token_expired"
            else "The access token is invalid."
        )
        raise not_authenticated(exc.code, message) from exc

    try:
        user_id = int(payload["sub"])
    except (TypeError, ValueError) as exc:
        raise not_authenticated("invalid_token", "The access token is invalid.") from exc

    user = db.get(User, user_id)
    if user is None or user.token_version != payload["ver"]:
        raise not_authenticated("invalid_token", "Your session is no longer valid. Please sign in again.")
    if not user.is_active:
        raise not_authenticated("account_inactive", "This account is inactive.")
    if user.must_change_password and request.url.path not in FIRST_SIGN_IN_PATHS:
        raise APIError(403, "password_change_required", "Choose your own password first.")
    return user


def require_roles(*roles: Role) -> Callable[..., User]:
    """Dependency factory: allow only users whose role is in ``roles``."""
    allowed = {r.value for r in roles}

    def dependency(user: User = Depends(get_current_user)) -> User:
        if user.role not in allowed:
            raise forbidden()
        return user

    return dependency


require_admin = require_roles(Role.SYSTEM_ADMIN)

# Learner records. Row-level visibility (Teachers see only assigned learners) is
# enforced in app.services.learner_service.get_visible_learner.
require_learner_readers = require_roles(Role.SNED_COORDINATOR, Role.SCHOOL_HEAD, Role.TEACHER)
require_learner_editors = require_roles(Role.SNED_COORDINATOR)

# Assessments: Teachers may write only for learners they can see (checked in
# the service via get_visible_learner). Removing documents is Coordinator-only.
require_assessment_writers = require_roles(Role.SNED_COORDINATOR, Role.TEACHER)
# Stage 16: only the Coordinator adds reports (creates assessments, uploads, starts reading).
require_report_uploaders = require_roles(Role.SNED_COORDINATOR)
require_document_deleters = require_roles(Role.SNED_COORDINATOR)
# Manual processing-status changes (allowed moves: app.services.assessment_status).
require_status_managers = require_roles(Role.SNED_COORDINATOR)
# Approving extracted findings (Stage 6). Running and editing uses require_assessment_writers.
require_extraction_approvers = require_roles(Role.SNED_COORDINATOR)
# Goal bank (Stage 7): only the Coordinator manages goals and the taxonomy.
require_goal_managers = require_roles(Role.SNED_COORDINATOR)
# IEP (Stage 9): drafts are edited by require_assessment_writers; only the Coordinator
# finalizes and starts amendments.
require_iep_finalizers = require_roles(Role.SNED_COORDINATOR)
# Year-end evaluation (Stage 12): only the Coordinator finalizes.
require_evaluation_finalizers = require_roles(Role.SNED_COORDINATOR)
