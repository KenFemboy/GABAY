"""Analytics aggregations (Stage 13). Definitions: app/services/analytics_definitions.py.

Every metric starts from ``scope()``: the learners the user may see (the same
rule as everywhere else in GABAY) narrowed by the filters. Counts are SQL
aggregates; goal statuses are computed with the Stage 11 rules because they
are not stored.
"""

from dataclasses import dataclass, field
from datetime import date, timedelta

from sqlalchemy import and_, distinct, exists, func, select
from sqlalchemy.orm import Session

from app.models.iep import Iep, IepGoal, IepStatus
from app.models.ilaw import IlawAlignment, IlawEntry
from app.models.learner import Learner, LearnerStatus
from app.models.progress import ProgressRecord
from app.models.user import User
from app.services import learner_service, progress_service
from app.services.progress_analysis import SEVERITY

FINALIZED = IepStatus.FINALIZED.value
DRAFT = IepStatus.DRAFT.value
STATUSES = sorted(SEVERITY, key=SEVERITY.get)  # below_aim first ... met last
WITH_DATA = {"met", "on_track", "below_aim", "no_recent_data"}


@dataclass
class Filters:
    school_year: str
    grade: str | None = None
    section: str | None = None
    date_from: date | None = None
    date_to: date | None = None


def school_year_period(school_year: str) -> tuple[date, date]:
    first = int(school_year[:4])
    return date(first, 6, 1), date(first + 1, 5, 31)


def current_school_year(today: date | None = None) -> str:
    today = today or _today()
    first = today.year if today.month >= 6 else today.year - 1
    return f"{first}-{first + 1}"


def _current_name(db) -> str:
    """The set-up current school year (Stage 16 Phase 3), else the June-May guess."""
    from app.services import school_year_service

    year = school_year_service.current(db)
    return year.name if year else current_school_year()


def _today() -> date:
    """Indirection so tests can pin 'today'."""
    return date.today()


def _pct(part: int, whole: int) -> float | None:
    return round(100 * part / whole, 1) if whole else None


# --- Scope ----------------------------------------------------------------------------------


def scope(user: User, f: Filters):
    """Select of Learner.id for the base population (role filter + filters)."""
    query = learner_service.visible_learners_query(user).with_only_columns(Learner.id).where(
        Learner.status == LearnerStatus.ACTIVE.value,
        Learner.school_year == f.school_year,
    )
    if f.grade:
        query = query.where(Learner.grade_level == f.grade)
    if f.section:
        query = query.where(func.lower(Learner.section) == f.section.strip().lower())
    return query


def filter_options(db: Session, user: User) -> dict:
    base = learner_service.visible_learners_query(user).subquery()
    years = sorted({r[0] for r in db.execute(select(base.c.school_year).distinct())}, reverse=True)
    grades = sorted({r[0] for r in db.execute(select(base.c.grade_level).distinct())},
                    key=lambda g: (g not in ("K",), g == "NG", int(g) if g.isdigit() else -1))
    sections = sorted({r[0] for r in db.execute(select(base.c.section).distinct())}, key=str.lower)
    return {"school_years": years, "grades": grades, "sections": sections, "current_school_year": _current_name(db)}


# --- Caseload & IEP coverage ---------------------------------------------------------------------


def _iep_exists(status: str, year: str):
    return exists().where(Iep.learner_id == Learner.id, Iep.school_year == year, Iep.status == status)


@dataclass
class Caseload:
    active_learners: int
    learners_by_grade: list[tuple[str, int]]
    iep_finalized: int
    iep_draft_only: int
    iep_none: int
    iep_coverage_pct: float | None
    reviews_due_30d: int


def caseload(db: Session, user: User, f: Filters, today: date | None = None) -> Caseload:
    today = today or _today()
    ids = scope(user, f)
    active = db.scalar(select(func.count(Learner.id)).where(Learner.id.in_(ids))) or 0
    by_grade = db.execute(
        select(Learner.grade_level, func.count()).where(Learner.id.in_(ids)).group_by(Learner.grade_level)
    ).all()
    finalized = db.scalar(select(func.count(Learner.id)).where(Learner.id.in_(ids), _iep_exists(FINALIZED, f.school_year))) or 0
    draft_only = db.scalar(select(func.count(Learner.id)).where(
        Learner.id.in_(ids), _iep_exists(DRAFT, f.school_year), ~_iep_exists(FINALIZED, f.school_year))) or 0
    reviews = db.scalar(select(func.count(Iep.id)).where(
        Iep.learner_id.in_(ids), Iep.school_year == f.school_year, Iep.status == FINALIZED,
        Iep.annual_review_date >= today, Iep.annual_review_date <= today + timedelta(days=30))) or 0
    order = {g: i for i, g in enumerate(["K", *map(str, range(1, 13)), "NG"])}
    return Caseload(
        active_learners=active,
        learners_by_grade=sorted(((g, n) for g, n in by_grade), key=lambda x: order.get(x[0], 99)),
        iep_finalized=finalized,
        iep_draft_only=draft_only,
        iep_none=active - finalized - draft_only,
        iep_coverage_pct=_pct(finalized, active),
        reviews_due_30d=reviews,
    )


# --- Goal progress ----------------------------------------------------------------------------------


@dataclass
class GoalRow:
    learner: Learner
    goal: IepGoal
    number: int
    status: str
    latest: float | None
    target: float | None
    unit: str | None


def goal_rows(db: Session, user: User, f: Filters, today: date | None = None) -> list[GoalRow]:
    ids = scope(user, f)
    rows = db.execute(
        select(Iep, Learner).join(Learner, Learner.id == Iep.learner_id)
        .where(Iep.learner_id.in_(ids), Iep.school_year == f.school_year, Iep.status == FINALIZED)
        .order_by(Learner.last_name, Learner.first_name, Iep.id)
    ).unique().all()
    out: list[GoalRow] = []
    for iep, learner in rows:
        for number, goal in enumerate(iep.goals, 1):
            gp = progress_service.goal_progress(db, goal, number, today)
            out.append(GoalRow(learner, goal, number, gp.status.status, gp.status.latest, goal.target_value, goal.target_unit))
    return out


@dataclass
class GoalProgress:
    goals_total: int
    goals_by_status: dict[str, int]
    goals_by_domain_status: list[dict]
    on_track_or_met_pct: float | None
    goals_below_aim: int


def goal_progress(db: Session, user: User, f: Filters, today: date | None = None) -> GoalProgress:
    rows = goal_rows(db, user, f, today)
    by_status = {s: 0 for s in STATUSES}
    by_domain: dict[str, dict[str, int]] = {}
    for r in rows:
        by_status[r.status] = by_status.get(r.status, 0) + 1
        domain = r.goal.domain or "other"
        by_domain.setdefault(domain, {s: 0 for s in STATUSES})[r.status] += 1
    with_data = sum(by_status[s] for s in WITH_DATA)
    return GoalProgress(
        goals_total=len(rows),
        goals_by_status=by_status,
        goals_by_domain_status=[
            {"domain": d, "total": sum(c.values()), "statuses": c}
            for d, c in sorted(by_domain.items(), key=lambda kv: -sum(kv[1].values()))
        ],
        on_track_or_met_pct=_pct(by_status["met"] + by_status["on_track"], with_data),
        goals_below_aim=by_status["below_aim"],
    )


# --- Activity over time -------------------------------------------------------------------------------


def activity_range(f: Filters) -> tuple[date, date]:
    start, end = school_year_period(f.school_year)
    return f.date_from or start, f.date_to or end


def _months(start: date, end: date) -> list[str]:
    out, y, m = [], start.year, start.month
    while (y, m) <= (end.year, end.month):
        out.append(f"{y:04d}-{m:02d}")
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    return out


@dataclass
class Activity:
    date_from: date
    date_to: date
    months: list[str]
    ilaw_per_month: list[int]
    progress_per_month: list[int]
    ilaw_total: int
    progress_total: int
    ilaw_linked: int
    ilaw_linked_pct: float | None


def activity(db: Session, user: User, f: Filters) -> Activity:
    start, end = activity_range(f)
    ids = scope(user, f)
    months = _months(start, end)
    index = {m: i for i, m in enumerate(months)}
    ilaw = [0] * len(months)
    progress = [0] * len(months)
    for (day,) in db.execute(select(IlawEntry.activity_date).where(
            IlawEntry.learner_id.in_(ids), IlawEntry.activity_date >= start, IlawEntry.activity_date <= end)):
        ilaw[index[day.strftime("%Y-%m")]] += 1
    for (day,) in db.execute(select(ProgressRecord.recorded_on).where(
            ProgressRecord.learner_id.in_(ids), ProgressRecord.recorded_on >= start, ProgressRecord.recorded_on <= end)):
        progress[index[day.strftime("%Y-%m")]] += 1
    linked = db.scalar(select(func.count(distinct(IlawEntry.id))).join(
        IlawAlignment, and_(IlawAlignment.entry_id == IlawEntry.id, IlawAlignment.status == "confirmed")
    ).where(IlawEntry.learner_id.in_(ids), IlawEntry.activity_date >= start, IlawEntry.activity_date <= end)) or 0
    return Activity(start, end, months, ilaw, progress, sum(ilaw), sum(progress), linked, _pct(linked, sum(ilaw)))


# --- Drill-down ----------------------------------------------------------------------------------------

LEARNER_METRICS = {"active_learners", "grade", "iep_finalized", "iep_draft_only", "iep_none", "reviews_due_30d"}
GOAL_METRICS = {"goals_total", "goal_status", "domain"}


@dataclass
class Drilldown:
    kind: str  # "learners" | "goals"
    learners: list[Learner] = field(default_factory=list)
    goals: list[GoalRow] = field(default_factory=list)


def drilldown(db: Session, user: User, f: Filters, metric: str, value: str | None, today: date | None = None) -> Drilldown:
    today = today or _today()
    if metric in LEARNER_METRICS:
        ids = scope(user, f)
        query = select(Learner).where(Learner.id.in_(ids))
        y = f.school_year
        if metric == "grade":
            query = query.where(Learner.grade_level == value)
        elif metric == "iep_finalized":
            query = query.where(_iep_exists(FINALIZED, y))
        elif metric == "iep_draft_only":
            query = query.where(_iep_exists(DRAFT, y), ~_iep_exists(FINALIZED, y))
        elif metric == "iep_none":
            query = query.where(~_iep_exists(FINALIZED, y), ~_iep_exists(DRAFT, y))
        elif metric == "reviews_due_30d":
            query = query.where(exists().where(
                Iep.learner_id == Learner.id, Iep.school_year == y, Iep.status == FINALIZED,
                Iep.annual_review_date >= today, Iep.annual_review_date <= today + timedelta(days=30)))
        learners = list(db.scalars(query.order_by(Learner.last_name, Learner.first_name)).unique())
        return Drilldown(kind="learners", learners=learners)
    rows = goal_rows(db, user, f, today)
    if metric == "goal_status":
        rows = [r for r in rows if r.status == value]
    elif metric == "domain":
        # "mathematics" or "mathematics:met,on_track" (several statuses allowed)
        domain, _, statuses = (value or "").partition(":")
        wanted = {s for s in statuses.split(",") if s}
        rows = [r for r in rows if (r.goal.domain or "other") == domain and (not wanted or r.status in wanted)]
    return Drilldown(kind="goals", goals=rows)
