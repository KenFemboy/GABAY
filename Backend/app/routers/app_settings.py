"""School-wide settings. Everyone signed in may read them; only the Administrator changes them."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.permissions import get_current_user, require_roles
from app.db.session import get_db
from app.models.audit import AuditCategory
from app.models.user import Role, User
from app.schemas.app_settings import AppSettingsRead, AppSettingsUpdate
from app.services import app_settings_service, audit

router = APIRouter(prefix="/api", tags=["settings"])


@router.get("/settings", response_model=AppSettingsRead)
def read_settings(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> AppSettingsRead:
    return AppSettingsRead(**app_settings_service.current(db))


@router.patch("/settings", response_model=AppSettingsRead)
def update_settings(
    payload: AppSettingsUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(Role.SYSTEM_ADMIN)),
) -> AppSettingsRead:
    changed = app_settings_service.update(db, user, payload.model_dump(exclude_none=True))
    if changed:
        audit.record(db, user=user, action="settings.update", category=AuditCategory.ADMIN,
                     summary="Changed school settings", details=changed)
    db.commit()
    return AppSettingsRead(**app_settings_service.current(db))
