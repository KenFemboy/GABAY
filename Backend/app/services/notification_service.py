"""The bell: create, list and mark notifications (missing features, phase 4).

Rules
- Only people who can open the learner are notified (learner_service visibility), and the list
  hides a notification whose learner the reader can no longer open (e.g. an ended assignment).
- Each notification is made once: ``dedupe_key`` + the person's id is unique.
- The hourly check (``hourly``, run by the OCR worker) adds goals falling behind (once a week
  per goal), annual reviews due in REVIEW_DAYS days and accounts never used after UNUSED_DAYS
  days, and deletes notifications older than KEEP_DAYS days.
"""

from __future__ import annotations

from collections.abc import Iterable
from datetime import UTC, date, datetime, timedelta
from urllib.parse import quote

from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.orm import Session

from app.models.iep import Iep, IepStatus
from app.models.learner import Learner, LearnerAssignment, LearnerStatus
from app.models.notification import Notification
from app.models.notification import NotificationKind as K
from app.models.user import Role, User, UserStatus
from app.services import learner_service

KEEP_DAYS = 90
REVIEW_DAYS = 14
UNUSED_DAYS = 7
BEHIND = {"below_aim", "no_recent_data"}


def _now() -> datetime:
    return datetime.now(UTC)


def _today() -> date:
    return date.today()


# --- Who may be told -------------------------------------------------------------------------


def _active(db: Session, *roles: Role) -> list[User]:
    return list(db.scalars(select(User).where(
        User.role.in_([r.value for r in roles]), User.status == UserStatus.ACTIVE.value).order_by(User.id)))


def teachers_of(db: Session, learner: Learner) -> list[User]:
    """Active Teachers assigned to the learner for the learner's school year."""
    return list(db.scalars(select(User).join(LearnerAssignment, LearnerAssignment.user_id == User.id).where(
        LearnerAssignment.learner_id == learner.id, LearnerAssignment.school_year == learner.school_year,
        User.role == Role.TEACHER.value, User.status == UserStatus.ACTIVE.value).order_by(User.id)))


def can_open(db: Session, user: User, learner_id: int) -> bool:
    query = learner_service.visible_learners_query(user).where(Learner.id == learner_id)
    return db.scalar(query.with_only_columns(Learner.id)) is not None


# --- Create ----------------------------------------------------------------------------------------


def notify(db: Session, users: Iterable[User], kind: K, *, learner: Learner | None = None, link: str | None = None,
           details: dict | None = None, key: str) -> int:
    """Add one notification per user who can open the learner and has not had ``key`` yet.

    Does not commit: it belongs to the caller's change. Returns how many were added.
    """
    wanted = {u.id: u for u in users if u.status == UserStatus.ACTIVE.value}
    if learner is not None:
        wanted = {uid: u for uid, u in wanted.items() if can_open(db, u, learner.id)}
    if not wanted:
        return 0
    keys = {uid: f"{key}:u{uid}" for uid in wanted}
    seen = set(db.scalars(select(Notification.dedupe_key).where(Notification.dedupe_key.in_(keys.values()))))
    added = 0
    for uid, dedupe_key in keys.items():
        if dedupe_key in seen:
            continue
        db.add(Notification(user_id=uid, kind=kind.value, learner_id=learner.id if learner else None, link=link,
                            details=details or {}, dedupe_key=dedupe_key))
        added += 1
    if added:
        db.flush()
    return added


def report_read(db: Session, job, *, failed: bool) -> None:
    """A report someone uploaded (or asked to read again) was read, or could not be read."""
    from app.models.assessment import Assessment, Document

    assessment = db.get(Assessment, job.assessment_id)
    if assessment is None:
        return
    learner = db.get(Learner, assessment.learner_id)
    document = db.get(Document, job.document_id)
    ids = {job.requested_by} | ({document.uploaded_by} if document else set())
    users = list(db.scalars(select(User).where(User.id.in_(ids))))
    base = f"/learners/{learner.id}"
    notify(db, users, K.REPORT_FAILED if failed else K.REPORT_READY, learner=learner,
           link=f"{base}?tab=assessments" if failed else f"{base}/assessments/{assessment.id}/check",
           details={"assessment_id": assessment.id}, key=f"report:{job.id}")


def iep_finalized(db: Session, iep: Iep) -> None:
    """School Heads and the learner's Teachers can now read the finalized IEP."""
    learner = db.get(Learner, iep.learner_id)
    users = _active(db, Role.SCHOOL_HEAD) + teachers_of(db, learner)
    notify(db, users, K.IEP_FINALIZED, learner=learner, link=f"/learners/{learner.id}/ieps/{iep.id}",
           details={"iep_id": iep.id, "version": iep.version_number}, key=f"iep_finalized:{iep.id}")


# --- The hourly check --------------------------------------------------------------------------------


def hourly(db: Session, today: date | None = None, now: datetime | None = None) -> dict[str, int]:
    """Run every check once and commit. Returns how many notifications each made (for the log)."""
    from app.services import progress_service

    today = today or _today()
    now = now or _now()
    made = {"goal_behind": 0, "review_due": 0, "account_unused": 0}

    coordinators = _active(db, Role.SNED_COORDINATOR)
    year, week, _ = today.isocalendar()
    for row in progress_service.attention(db, None, BEHIND, today):
        learner, goal = row["learner"], row["progress"].goal
        if learner.status != LearnerStatus.ACTIVE.value:
            continue
        made["goal_behind"] += notify(
            db, coordinators + teachers_of(db, learner), K.GOAL_BEHIND, learner=learner,
            link=f"/learners/{learner.id}?tab=progress",
            details={"goal": row["progress"].number, "status": row["progress"].status.status},
            key=f"goal_behind:{goal.id}:{year}-W{week:02d}")

    due = db.execute(select(Iep, Learner).join(Learner, Learner.id == Iep.learner_id).where(
        Iep.status == IepStatus.FINALIZED.value, Learner.status == LearnerStatus.ACTIVE.value,
        Iep.annual_review_date >= today, Iep.annual_review_date <= today + timedelta(days=REVIEW_DAYS))).unique().all()
    for iep, learner in due:
        made["review_due"] += notify(
            db, coordinators, K.REVIEW_DUE, learner=learner, link=f"/learners/{learner.id}/ieps/{iep.id}",
            details={"date": iep.annual_review_date.isoformat()}, key=f"review_due:{iep.id}:{iep.annual_review_date}")

    admins = _active(db, Role.SYSTEM_ADMIN)
    unused = db.scalars(select(User).where(
        User.status == UserStatus.ACTIVE.value, User.last_login_at.is_(None),
        User.created_at <= now - timedelta(days=UNUSED_DAYS)).order_by(User.id))
    for account in unused:
        made["account_unused"] += notify(
            db, [a for a in admins if a.id != account.id], K.ACCOUNT_UNUSED,
            link=f"/admin/users?search={quote(account.email)}", details={"name": account.name},
            key=f"account_unused:{account.id}")

    db.execute(delete(Notification).where(Notification.created_at < now - timedelta(days=KEEP_DAYS)))
    db.commit()
    return made


# --- Read ------------------------------------------------------------------------------------------


def _mine(db: Session, user: User):
    """This user's notifications whose learner they can still open."""
    visible = learner_service.visible_learners_query(user).with_only_columns(Learner.id)
    return select(Notification).where(
        Notification.user_id == user.id, or_(Notification.learner_id.is_(None), Notification.learner_id.in_(visible)))


def short_name(learner: Learner) -> str:
    """"Andrea M.": enough to recognise the learner in a list that others may see over a shoulder."""
    return f"{learner.first_name} {learner.last_name[:1]}." if learner.last_name else learner.first_name


def page(db: Session, user: User, *, offset: int = 0, limit: int = 20) -> dict:
    mine = _mine(db, user).subquery()
    total = db.scalar(select(func.count()).select_from(mine)) or 0
    unread = db.scalar(select(func.count()).select_from(mine).where(mine.c.read_at.is_(None))) or 0
    rows = list(db.scalars(_mine(db, user).order_by(Notification.created_at.desc(), Notification.id.desc())
                           .offset(offset).limit(limit)))
    learner_ids = {n.learner_id for n in rows if n.learner_id}
    names = {lr.id: short_name(lr) for lr in db.scalars(select(Learner).where(Learner.id.in_(learner_ids)))} \
        if learner_ids else {}
    items = [{"id": n.id, "kind": n.kind, "learner_id": n.learner_id, "learner_name": names.get(n.learner_id),
              "link": n.link, "details": n.details or {}, "created_at": n.created_at, "read_at": n.read_at}
             for n in rows]
    return {"items": items, "total": total, "unread": unread}


def unread_count(db: Session, user: User) -> int:
    mine = _mine(db, user).subquery()
    return db.scalar(select(func.count()).select_from(mine).where(mine.c.read_at.is_(None))) or 0


def mark_read(db: Session, user: User, ids: list[int] | None) -> int:
    """Mark ``ids`` (or every unread one when None) as read. Returns the new unread count."""
    query = update(Notification).where(Notification.user_id == user.id, Notification.read_at.is_(None))
    if ids is not None:
        query = query.where(Notification.id.in_(ids))
    db.execute(query.values(read_at=_now()))
    db.commit()
    return unread_count(db, user)
