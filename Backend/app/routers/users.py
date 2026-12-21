from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.errors import not_found
from app.core.permissions import require_admin, require_roles
from app.db.session import get_db
from app.models.audit import AuditCategory
from app.models.user import Role, User, UserStatus
from app.schemas.user import OneTimePassword, UserBrief, UserCreate, UserCreated, UserList, UserRead, UserUpdate
from app.services import audit, learner_service, user_service

router = APIRouter(prefix="/api/users", tags=["users"])


@router.get("", response_model=UserList)
def list_users(
    search: str | None = Query(default=None, max_length=100),
    role: Role | None = None,
    status_filter: UserStatus | None = Query(default=None, alias="status"),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> UserList:
    items, total = user_service.list_users(
        db, search=search, role=role, status=status_filter, offset=offset, limit=limit
    )
    return UserList(items=[UserRead.model_validate(u) for u in items], total=total)


@router.get("/teachers", response_model=list[UserBrief])
def list_teachers(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(Role.SNED_COORDINATOR, Role.SYSTEM_ADMIN)),
) -> list[User]:
    """Active Teachers (id and name only), for assigning learners."""
    return learner_service.list_assignable_teachers(db)


@router.post("", response_model=UserCreated, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> User:
    """Without a password, the server makes a one-time password and returns it once."""
    user = user_service.create_user(db, payload)
    details = {"role": user.role, "status": user.status}
    if user.one_time_password is not None:
        details["one_time"] = True  # never the password itself
    audit.record(db, user=admin, action="user.create", category=AuditCategory.ADMIN,
                 summary="Created user account", entity=("user", user.id), details=details, commit=True)
    return user


@router.post("/{user_id}/one-time-password", response_model=OneTimePassword)
def one_time_password(
    user_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> dict:
    """"Set a new password": the server makes one, signs the account out everywhere and returns it once."""
    user = db.get(User, user_id)
    if user is None:
        raise not_found("User not found.")
    password = user_service.set_one_time_password(db, user)
    audit.record(db, user=admin, action="user.password_reset", category=AuditCategory.ADMIN,
                 summary="Reset user password", entity=("user", user.id), details={"one_time": True},
                 commit=True)
    return {"user": user, "one_time_password": password}


@router.get("/{user_id}", response_model=UserRead)
def get_user(
    user_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise not_found("User not found.")
    return user


@router.patch("/{user_id}", response_model=UserRead)
def update_user(
    user_id: int,
    payload: UserUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise not_found("User not found.")
    changes = payload.model_dump(exclude_unset=True)
    password_reset = changes.pop("password", None) is not None
    fields = audit.changed_fields(user, changes)
    old_role, old_status = user.role, user.status
    updated = user_service.update_user(db, user, payload, acting_user=admin)
    details: dict = {"fields": fields}
    if updated.role != old_role:
        details["role"] = {"from": old_role, "to": updated.role}
    if updated.status != old_status:
        details["status"] = {"from": old_status, "to": updated.status}
    if fields:
        audit.record(db, user=admin, action="user.update", category=AuditCategory.ADMIN,
                     summary="Updated user account", entity=("user", updated.id), details=details)
    if password_reset:
        audit.record(db, user=admin, action="user.password_reset", category=AuditCategory.ADMIN,
                     summary="Reset user password", entity=("user", updated.id))
    db.commit()
    return updated
