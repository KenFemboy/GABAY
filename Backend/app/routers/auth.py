from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import APIError
from app.core.permissions import get_current_user
from app.core.security import create_access_token
from app.db.session import get_db
from app.models.audit import AuditCategory
from app.models.user import User
from app.schemas.auth import ChangePasswordRequest, LoginRequest, TokenResponse
from app.schemas.user import UserRead
from app.services import audit, user_service

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    settings = get_settings()
    email = payload.email.strip().lower()
    # Throttling is per email and applies whether or not the account exists, so the
    # 429 response does not reveal which emails are registered.
    if audit.recent_failed_logins(db, email, settings.login_lockout_minutes) >= settings.login_max_failures:
        audit.record(db, user=None, actor_label="anonymous", action="auth.login_throttled",
                     category=AuditCategory.AUTH, summary="Sign-in blocked after repeated failures",
                     details={"email": email}, commit=True)
        raise APIError(
            429, "too_many_attempts",
            f"Too many failed sign-in attempts. Try again in {settings.login_lockout_minutes} minutes.",
            headers={"Retry-After": str(settings.login_lockout_minutes * 60)},
        )
    try:
        user = user_service.authenticate(db, payload.email, payload.password)
    except APIError as exc:
        # The attempted email is recorded (never the password) so repeated failures
        # against one account can be spotted. The response stays generic.
        known = user_service.get_by_email(db, payload.email)
        audit.record(
            db, user=None, actor_label="anonymous", action="auth.login_failed",
            category=AuditCategory.AUTH, summary="Failed sign-in",
            entity=("user", known.id) if known else None,
            details={"email": email, "code": exc.code},
            commit=True,
        )
        raise
    audit.record(db, user=user, action="auth.login", category=AuditCategory.AUTH,
                 summary="Signed in", entity=("user", user.id), commit=True)
    token, expires_in = create_access_token(user.id, user.token_version)
    return TokenResponse(
        access_token=token,
        expires_in=expires_in,
        user=UserRead.model_validate(user),
    )


@router.post("/refresh", response_model=TokenResponse)
def refresh(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> TokenResponse:
    """A new short-lived token for a token that is still good (the "Stay signed in" button).

    ``get_current_user`` already refuses expired, old (password changed) and inactive accounts'
    tokens, so an ended session can only be opened again with the password. The old token is not
    cancelled; it ends by itself at its own time.
    """
    token, expires_in = create_access_token(current_user.id, current_user.token_version)
    audit.record(db, user=current_user, action="auth.refresh", category=AuditCategory.AUTH,
                 summary="Stayed signed in", entity=("user", current_user.id), commit=True)
    return TokenResponse(access_token=token, expires_in=expires_in, user=UserRead.model_validate(current_user))


@router.get("/me", response_model=UserRead)
def me(current_user: User = Depends(get_current_user)) -> User:
    return current_user


@router.post("/change-password", response_model=TokenResponse)
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TokenResponse:
    """Every older token stops working (other devices are signed out); this device gets a new one.

    Before December 2026 this answered 204 with no token; the website accepts both.
    """
    user_service.change_password(db, current_user, payload.current_password, payload.new_password)
    audit.record(db, user=current_user, action="auth.password_changed", category=AuditCategory.AUTH,
                 summary="Changed own password", entity=("user", current_user.id), commit=True)
    token, expires_in = create_access_token(current_user.id, current_user.token_version)
    return TokenResponse(access_token=token, expires_in=expires_in, user=UserRead.model_validate(current_user))


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> None:
    """Access tokens are stateless; the client discards its token.

    Changing the password or being deactivated invalidates all existing tokens.
    The call is audit-logged.
    """
    audit.record(db, user=current_user, action="auth.logout", category=AuditCategory.AUTH,
                 summary="Signed out", entity=("user", current_user.id), commit=True)
    return None
