"""The bell: the signed-in user's notifications (missing features, phase 4).

Every role has notifications; each person reads and marks only their own. Marking as read is
the reader's own state, not a record, so it is not written to the audit log.
"""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.permissions import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.notification import MarkRead, NotificationPage, Unread
from app.services import notification_service

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


@router.get("", response_model=NotificationPage)
def list_notifications(
    offset: int = Query(0, ge=0), limit: int = Query(20, ge=1, le=50),
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> dict:
    """Newest first, with how many are unread."""
    return notification_service.page(db, user, offset=offset, limit=limit)


@router.post("/read", response_model=Unread)
def mark_read(body: MarkRead, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    return {"unread": notification_service.mark_read(db, user, None if body.all else body.ids)}
