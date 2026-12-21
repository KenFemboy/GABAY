"""To-do home per role (Stage 16).

Returns cards ordered by urgency. Every count is limited to what the user may see
(learner_service.visible_learners_query), so a Teacher never sees an unassigned learner.
Card fields:
  key      stable id, also the i18n key ("home.card.<key>")
  tone     reading | check | alert | done | info   (drives icon + colour on the frontend)
  count    number shown on the card
  items    up to MAX_ITEMS rows {label, sublabel, to}
  to       where the card's main button goes

The Coordinator also gets ``steps`` (how many active learners are at each of the 5 steps) and
``coming_up`` (the next dated things in COMING_UP_DAYS days). Other roles get None for both.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from urllib.parse import quote

from sqlalchemy import exists, func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.assessment import Assessment
from app.models.audit import AuditLog
from app.models.evaluation import Evaluation
from app.models.extraction import ExtractionVersion
from app.models.iep import Iep, IepGoal
from app.models.ilaw import IlawEntry
from app.models.learner import Learner, LearnerAssignment
from app.models.matching import GoalRecommendation
from app.models.progress import ProgressRecord
from app.models.user import Role, User
from app.services import journey_service, learner_service, progress_service, school_year_service
from app.services.ocr_service import tesseract_status

MAX_ITEMS = 5
# Failed sign-ins on ONE account that count as unusual (the audit page marks them the same way).
UNUSUAL_FAILURES = 5
UNUSUAL_MINUTES = 15
TONE_ORDER = {"alert": 0, "check": 1, "reading": 2, "info": 3, "done": 4}
COMING_UP_DAYS = 30
COMING_UP_MAX = 5


@dataclass
class Card:
    key: str
    tone: str
    count: int
    to: str | None = None
    items: list[dict] = field(default_factory=list)


def _today() -> date:
    return date.today()


def _active_visible(user: User):
    return learner_service.visible_learners_query(user).where(Learner.status == "active")


def _visible_ids(user: User):
    return _active_visible(user).with_only_columns(Learner.id)


def _item(learner: Learner, sublabel: str, to: str) -> dict:
    return {"label": learner.full_name, "sublabel": sublabel, "to": to, "learner_id": learner.id}


def _cards_from(rows, key, tone, to, make_item) -> Card | None:
    rows = list(rows)
    if not rows:
        return None
    return Card(key, tone, len(rows), to, [make_item(r) for r in rows[:MAX_ITEMS]])


# --- Coordinator ------------------------------------------------------------------------------


def coordinator_cards(db: Session, user: User) -> list[Card]:
    ids = _visible_ids(user)
    today = _today()
    cards: list[Card | None] = []

    approved = select(ExtractionVersion.id).join(Assessment).where(
        Assessment.learner_id == Learner.id, ExtractionVersion.status == "approved")
    to_check = db.execute(
        select(Assessment, Learner).join(Learner, Learner.id == Assessment.learner_id).where(
            Learner.id.in_(ids),
            (Assessment.processing_status.in_(["processed", "needs_review"]))
            | ((Assessment.processing_status == "finalized") & ~exists(approved))
            | ((Assessment.processing_status == "uploaded") & Assessment.ocr_jobs.any(status="failed")),
        ).order_by(Assessment.updated_at)
    ).unique().all()
    cards.append(_cards_from(
        to_check, "reports_to_check", "check", "/learners",
        lambda r: _item(r[1], r[0].assessment_date.isoformat(),
                        f"/learners/{r[1].id}/assessments/{r[0].id}/check")))

    reading = db.execute(
        select(Assessment, Learner).join(Learner, Learner.id == Assessment.learner_id).where(
            Learner.id.in_(ids), Assessment.processing_status == "processing")
    ).unique().all()
    cards.append(_cards_from(reading, "reports_reading", "reading", "/learners",
                             lambda r: _item(r[1], r[0].assessment_date.isoformat(), f"/learners/{r[1].id}")))

    has_approved = exists(approved)
    has_selected = exists().where(GoalRecommendation.learner_id == Learner.id,
                                  GoalRecommendation.status == "accepted")
    choose = db.scalars(_active_visible(user).where(has_approved, ~has_selected).order_by(Learner.last_name))
    cards.append(_cards_from(choose, "goals_to_choose", "check", "/learners",
                             lambda lr: _item(lr, lr.learner_code, f"/learners/{lr.id}/goals")))

    drafts = db.execute(
        select(Iep, Learner).join(Learner, Learner.id == Iep.learner_id).where(
            Learner.id.in_(ids), Iep.status == "draft").order_by(Iep.updated_at)
    ).unique().all()
    cards.append(_cards_from(drafts, "iep_drafts", "check", "/learners",
                             lambda r: _item(r[1], f"v{r[0].version_number}", f"/learners/{r[1].id}/ieps/{r[0].id}")))

    behind = progress_service.attention(db, user, {"below_aim", "no_recent_data"}, today)
    cards.append(_cards_from(behind, "goals_behind", "alert", "/progress/attention",
                             lambda r: _item(r["learner"], f"Goal {r['progress'].number}",
                                             f"/learners/{r['learner'].id}?tab=progress")))

    # Stage 16 Phase 3: after a new school year is made current, learners still in last year.
    year = school_year_service.current(db)
    if year is not None:
        behind_year = list(db.scalars(_active_visible(user).where(Learner.school_year != year.name)
                                      .order_by(Learner.last_name, Learner.first_name)))
        cards.append(_cards_from(behind_year, "learners_not_moved", "check", "/admin/school-year/rollover",
                                 lambda lr: _item(lr, lr.school_year, f"/learners/{lr.id}")))

    due = db.execute(
        select(Iep, Learner).join(Learner, Learner.id == Iep.learner_id).where(
            Learner.id.in_(ids), Iep.status == "finalized",
            Iep.annual_review_date >= today, Iep.annual_review_date <= today + timedelta(days=30),
        ).order_by(Iep.annual_review_date)
    ).unique().all()
    cards.append(_cards_from(due, "reviews_due", "info", "/analytics/drilldown?metric=reviews_due_30d",
                             lambda r: _item(r[1], r[0].annual_review_date.isoformat(),
                                             f"/learners/{r[1].id}/ieps/{r[0].id}")))
    return [c for c in cards if c]


def learner_steps(db: Session, user: User) -> dict:
    """{"total", "steps": [{"key", "count"}]} for the active learners this user can see.

    A learner with every step done is still on step 5 (Tracking): the learner list shows them there too.
    """
    learners = list(db.scalars(_active_visible(user)))
    found = journey_service.journeys(db, learners)
    counts = dict.fromkeys(journey_service.STEPS, 0)
    for learner in learners:
        counts[found[learner.id]["current"] or "tracking"] += 1
    return {"total": len(learners), "steps": [{"key": k, "count": v} for k, v in counts.items()]}


def coming_up(db: Session, user: User) -> list[dict]:
    """The next COMING_UP_MAX dated things in the next COMING_UP_DAYS days, soonest first.

    Annual IEP reviews, goal progress checks (one row per IEP and day, with how many goals) and the
    end of the current school year. Only finalized IEPs of active learners this user can see.
    """
    today = _today()
    last = today + timedelta(days=COMING_UP_DAYS)
    found: list[dict] = []
    finalized = (select(Iep, Learner).join(Learner, Learner.id == Iep.learner_id)
                 .where(Learner.id.in_(_visible_ids(user)), Iep.status == "finalized"))
    for iep, learner in db.execute(finalized.where(
            Iep.annual_review_date >= today, Iep.annual_review_date <= last)).unique().all():
        found.append({"date": iep.annual_review_date, "kind": "annual_review", "label": learner.full_name,
                      "learner_id": learner.id, "to": f"/learners/{learner.id}/ieps/{iep.id}", "count": 1})
    # Review dates are a JSON list, so they are compared here rather than in SQL.
    counts: dict[tuple[int, int, date], int] = defaultdict(int)
    rows = db.execute(finalized.with_only_columns(IepGoal.review_dates, Iep.id, Learner.id)
                      .join(IepGoal, IepGoal.iep_id == Iep.id)).all()
    for review_dates, iep_id, learner_id in rows:
        for value in review_dates or []:
            day = date.fromisoformat(value)
            if today <= day <= last:
                counts[(learner_id, iep_id, day)] += 1
    names = {lr.id: lr.full_name for lr in db.scalars(
        select(Learner).where(Learner.id.in_({k[0] for k in counts})))} if counts else {}
    found.extend({"date": day, "kind": "goal_review", "label": names[learner_id], "learner_id": learner_id,
                  "to": f"/learners/{learner_id}?tab=progress", "count": n}
                 for (learner_id, _, day), n in counts.items())
    year = school_year_service.current(db)
    if year is not None and today <= year.end_date <= last:
        found.append({"date": year.end_date, "kind": "year_end", "label": year.name, "learner_id": None,
                      "to": None, "count": 1})
    found.sort(key=lambda r: (r["date"], r["kind"] != "annual_review", r["label"]))
    return found[:COMING_UP_MAX]


# --- Teacher ----------------------------------------------------------------------------------


def teacher_cards(db: Session, user: User) -> list[Card]:
    today = _today()
    week_start = today - timedelta(days=today.weekday())
    learners = list(db.scalars(
        _active_visible(user).where(exists().where(
            Iep.learner_id == Learner.id, Iep.status == "finalized", Iep.school_year == Learner.school_year))
        .order_by(Learner.last_name, Learner.first_name)
    ))
    cards: list[Card] = []
    for learner in learners:
        last_ilaw = db.scalar(select(func.max(IlawEntry.activity_date)).where(
            IlawEntry.learner_id == learner.id, IlawEntry.activity_date >= week_start))
        last_progress = db.scalar(select(func.max(ProgressRecord.recorded_on)).where(
            ProgressRecord.learner_id == learner.id, ProgressRecord.recorded_on >= week_start))
        logged = max([d for d in (last_ilaw, last_progress) if d], default=None)
        cards.append(Card(
            "log_week" if logged is None else "logged_week", "check" if logged is None else "done", 1,
            f"/learners/{learner.id}/log",
            [{"label": learner.full_name, "sublabel": logged.isoformat() if logged else "",
              "to": f"/learners/{learner.id}/log", "learner_id": learner.id}],
        ))
    behind = progress_service.attention(db, user, {"below_aim", "no_recent_data"}, today)
    card = _cards_from(behind, "goals_behind", "alert", "/progress/attention",
                       lambda r: _item(r["learner"], f"Goal {r['progress'].number}",
                                       f"/learners/{r['learner'].id}?tab=progress"))
    return ([card] if card else []) + cards


# --- School Head --------------------------------------------------------------------------------


def head_cards(db: Session, user: User) -> list[Card]:
    ids = _visible_ids(user)
    since = datetime.now(UTC) - timedelta(days=30)
    cards: list[Card | None] = []
    behind = progress_service.attention(db, user, {"below_aim", "no_recent_data"}, _today())
    cards.append(_cards_from(behind, "goals_behind", "alert", "/progress/attention",
                             lambda r: _item(r["learner"], f"Goal {r['progress'].number}",
                                             f"/learners/{r['learner'].id}?tab=progress")))
    ieps = db.execute(select(Iep, Learner).join(Learner, Learner.id == Iep.learner_id).where(
        Learner.id.in_(ids), Iep.status == "finalized", Iep.finalized_at >= since).order_by(Iep.finalized_at.desc())
    ).unique().all()
    cards.append(_cards_from(ieps, "recent_ieps", "info", "/learners",
                             lambda r: _finished(_item(r[1], f"v{r[0].version_number}", f"/learners/{r[1].id}/ieps/{r[0].id}"),
                                                 r[0], len(r[0].goals))))
    evals = db.execute(select(Evaluation, Learner).join(Learner, Learner.id == Evaluation.learner_id).where(
        Learner.id.in_(ids), Evaluation.status == "finalized", Evaluation.finalized_at >= since)
        .order_by(Evaluation.finalized_at.desc())
    ).unique().all()
    cards.append(_cards_from(evals, "recent_evaluations", "info", "/learners",
                             lambda r: _finished(_item(r[1], r[0].school_year, f"/learners/{r[1].id}/evaluations/{r[0].id}"),
                                                 r[0], len((r[0].content or {}).get("goals") or []))))
    return [c for c in cards if c]


def _finished(item: dict, record: Iep | Evaluation, goal_count: int) -> dict:
    """"Finalized Jan 9 by Maria Reyes · 4 goals" for the School Head's "Recently finished"."""
    return {**item, "finalized_at": record.finalized_at, "finalized_by_name": record.finalized_by_name,
            "goal_count": goal_count}


# --- System Administrator -------------------------------------------------------------------------


def unusual_signins(db: Session, since: datetime) -> dict[str, int]:
    """Accounts with UNUSUAL_FAILURES or more failed sign-ins inside UNUSUAL_MINUTES since ``since``.

    Returns {email: failed sign-ins since then}, the most attempts first.
    """
    rows = db.execute(
        select(AuditLog.details["email"].as_string(), AuditLog.occurred_at)
        .where(AuditLog.action == "auth.login_failed", AuditLog.occurred_at >= since)
        .order_by(AuditLog.occurred_at)).all()
    times: dict[str, list[datetime]] = {}
    for email, at in rows:
        if email:
            times.setdefault(email, []).append(at)
    window = timedelta(minutes=UNUSUAL_MINUTES)
    last = UNUSUAL_FAILURES - 1
    found = {email: len(at) for email, at in times.items()
             if any(at[i + last] - at[i] <= window for i in range(len(at) - last))}
    return dict(sorted(found.items(), key=lambda e: (-e[1], e[0])))


def admin_cards(db: Session, user: User) -> list[Card]:
    today = _today()
    year = school_year_service.current_name(db, today)
    cards: list[Card | None] = []
    current = school_year_service.current(db)
    if current is None or today > current.end_date:
        cards.append(Card("school_year_setup", "check", 1, "/admin/school-year"))
    elif (current.end_date - today).days <= 30 and not any(
            y.start_date > current.end_date for y in school_year_service.list_years(db)):
        cards.append(Card("school_year_next", "info", 1, "/admin/school-year"))

    def find(u: User) -> str:
        return f"/admin/users?search={quote(u.email)}"

    waiting = db.scalars(select(User).where(
        User.status == "active", User.last_login_at.is_(None)).order_by(User.name))
    cards.append(_cards_from(waiting, "accounts_waiting", "check", "/admin/users?status=waiting",
                             lambda u: {"label": u.name, "sublabel": u.role, "to": find(u)}))
    assigned = exists().where(LearnerAssignment.user_id == User.id, LearnerAssignment.school_year == year)
    unassigned = list(db.scalars(select(User).where(
        User.role == Role.TEACHER.value, User.status == "active", ~assigned).order_by(User.name)))
    # Only the Coordinator can assign learners, and the Admin cannot open the learner list.
    cards.append(_cards_from(unassigned, "teachers_unassigned", "check", "/admin/users?role=teacher",
                             lambda u: {"label": u.name, "sublabel": year, "to": find(u)}))
    since = datetime.now(UTC) - timedelta(hours=24)
    sign_ins = "/admin/audit?category=auth"
    unusual = unusual_signins(db, since)
    failed = db.scalar(select(func.count(AuditLog.id)).where(
        AuditLog.action.in_(["auth.login_failed", "auth.login_throttled"]), AuditLog.occurred_at >= since)) or 0
    if unusual:
        cards.append(_cards_from(unusual.items(), "unusual_signins", "alert", sign_ins,
                                 lambda e: {"label": e[0], "sublabel": str(e[1]), "to": None}))
    elif failed:
        cards.append(Card("failed_signins", "alert" if failed >= 10 else "info", failed, sign_ins))
    settings = get_settings()
    reading_ok = tesseract_status(settings)["ocr_available"]
    cards.append(Card("system_health", "done" if reading_ok else "alert", 0 if reading_ok else 1, "/admin/health", [
        {"label": "database", "sublabel": "ok", "to": None},
        {"label": "reading", "sublabel": "ok" if reading_ok else "missing", "to": None},
        {"label": "storage", "sublabel": settings.storage_backend, "to": None},
    ]))
    return [c for c in cards if c]


BUILDERS = {
    Role.SNED_COORDINATOR.value: coordinator_cards,
    Role.TEACHER.value: teacher_cards,
    Role.SCHOOL_HEAD.value: head_cards,
    Role.SYSTEM_ADMIN.value: admin_cards,
}


def home(db: Session, user: User) -> dict:
    cards = BUILDERS[user.role](db, user)
    # Teacher learner cards keep their alphabetical order after the alerts.
    if user.role != Role.TEACHER.value:
        cards.sort(key=lambda c: TONE_ORDER.get(c.tone, 9))
    coordinator = user.role == Role.SNED_COORDINATOR.value
    return {"role": user.role, "school_year": school_year_service.current_name(db, _today()),
            "cards": [c.__dict__ for c in cards],
            "steps": learner_steps(db, user) if coordinator else None,
            "coming_up": coming_up(db, user) if coordinator else None}
