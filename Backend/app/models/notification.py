"""In-app notifications: the bell (missing features, phase 4).

One row per person. The sentence is written by the website from ``kind`` and ``details``; the
learner's name is looked up when the list is read, so a renamed learner shows the new name.
``dedupe_key`` makes repeated checks (the hourly worker run) create each notification once.
No e-mail or push notifications are sent.
"""

from datetime import datetime
from enum import StrEnum

from sqlalchemy import JSON, CheckConstraint, DateTime, ForeignKey, Index, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, in_list


class NotificationKind(StrEnum):
    REPORT_READY = "report_ready"      # a report you uploaded was read: check the findings
    REPORT_FAILED = "report_failed"    # ... could not be read
    IEP_FINALIZED = "iep_finalized"    # School Head and the learner's teachers
    GOAL_BEHIND = "goal_behind"        # Coordinator and the learner's teachers, once a week per goal
    REVIEW_DUE = "review_due"          # annual IEP review in 14 days (Coordinator)
    ACCOUNT_UNUSED = "account_unused"  # an account never signed in 7 days after it was made (Administrator)


class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (
        CheckConstraint(in_list("kind", NotificationKind), name="ck_notifications_kind"),
        Index("ix_notifications_user_created", "user_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    learner_id: Mapped[int | None] = mapped_column(ForeignKey("learners.id", ondelete="CASCADE"))
    link: Mapped[str | None] = mapped_column(String(300))
    details: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    dedupe_key: Mapped[str | None] = mapped_column(String(160), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
