"""Analytics API (Stage 13). All numbers are role-filtered through analytics_service.scope()."""

import re
from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.errors import APIError
from app.core.permissions import require_learner_readers
from app.db.session import get_db
from app.models.audit import AuditCategory
from app.models.learner import GradeLevel
from app.models.user import User
from app.schemas.analytics import (
    ActivityRead,
    AppliedFilters,
    CaseloadRead,
    Definitions,
    DomainStatus,
    DrilldownRead,
    DrillGoal,
    DrillLearner,
    FilterOptions,
    GoalProgressRead,
    GradeCount,
    MetricDefinition,
    Overview,
)
from app.services import analytics_service, audit, school_year_service
from app.services.analytics_definitions import BASE_POPULATION, METRICS
from app.services.analytics_service import GOAL_METRICS, LEARNER_METRICS, STATUSES, Filters

router = APIRouter(prefix="/api/analytics", tags=["analytics"])

MAX_RANGE_DAYS = 24 * 31


def _bad(field: str, message: str) -> APIError:
    return APIError(422, "validation_error", "The request data is invalid.", details=[{"field": field, "message": message}])


def filters(
    school_year: str | None = None,
    grade: str | None = None,
    section: str | None = Query(default=None, max_length=50),
    date_from: date | None = Query(default=None, alias="from"),
    date_to: date | None = Query(default=None, alias="to"),
    db: Session = Depends(get_db),
) -> Filters:
    year = school_year or school_year_service.current_name(db)
    match = re.fullmatch(r"(\d{4})-(\d{4})", year)
    if not match or int(match.group(2)) != int(match.group(1)) + 1:
        raise _bad("school_year", "Use the form 2025-2026.")
    if grade and grade not in {g.value for g in GradeLevel}:
        raise _bad("grade", "Unknown grade level.")
    if date_from and date_to:
        if date_from > date_to:
            raise _bad("from", "The start date must be on or before the end date.")
        if (date_to - date_from).days > MAX_RANGE_DAYS:
            raise _bad("to", "Choose a range of at most 24 months.")
    return Filters(school_year=year, grade=grade or None, section=(section or "").strip() or None,
                   date_from=date_from, date_to=date_to)


def _applied(f: Filters) -> AppliedFilters:
    return AppliedFilters(school_year=f.school_year, grade=f.grade, section=f.section)


@router.get("/filters", response_model=FilterOptions)
def filter_options(db: Session = Depends(get_db), user: User = Depends(require_learner_readers)):
    return FilterOptions(**analytics_service.filter_options(db, user))


@router.get("/definitions", response_model=Definitions)
def definitions(_: User = Depends(require_learner_readers)):
    return Definitions(base_population=BASE_POPULATION,
                       metrics={k: MetricDefinition(**v) for k, v in METRICS.items()})


@router.get("/overview", response_model=Overview)
def overview(f: Filters = Depends(filters), db: Session = Depends(get_db), user: User = Depends(require_learner_readers)):
    c = analytics_service.caseload(db, user, f)
    g = analytics_service.goal_progress(db, user, f)
    return Overview(
        filters=_applied(f),
        caseload=CaseloadRead(
            active_learners=c.active_learners,
            learners_by_grade=[GradeCount(grade=gr, count=n) for gr, n in c.learners_by_grade],
            iep_finalized=c.iep_finalized, iep_draft_only=c.iep_draft_only, iep_none=c.iep_none,
            iep_coverage_pct=c.iep_coverage_pct, reviews_due_30d=c.reviews_due_30d,
        ),
        goals=GoalProgressRead(
            goals_total=g.goals_total, goals_by_status=g.goals_by_status,
            goals_by_domain_status=[DomainStatus(**d) for d in g.goals_by_domain_status],
            on_track_or_met_pct=g.on_track_or_met_pct, goals_below_aim=g.goals_below_aim,
        ),
    )


@router.get("/activity", response_model=ActivityRead)
def activity(f: Filters = Depends(filters), db: Session = Depends(get_db), user: User = Depends(require_learner_readers)):
    a = analytics_service.activity(db, user, f)
    return ActivityRead(filters=_applied(f), **a.__dict__)


@router.get("/drilldown", response_model=DrilldownRead)
def drilldown(
    metric: str,
    value: str | None = Query(default=None, max_length=60),
    f: Filters = Depends(filters),
    db: Session = Depends(get_db),
    user: User = Depends(require_learner_readers),
):
    if metric not in LEARNER_METRICS | GOAL_METRICS:
        raise _bad("metric", "Unknown metric.")
    if metric == "goal_status" and value not in STATUSES:
        raise _bad("value", "Unknown goal status.")
    if metric in ("grade", "domain") and not value:
        raise _bad("value", "A value is required for this metric.")
    d = analytics_service.drilldown(db, user, f, metric, value)
    learners = [DrillLearner(id=l.id, full_name=l.full_name, learner_code=l.learner_code,
                             grade_level=l.grade_level, section=l.section) for l in d.learners]
    goals = [DrillGoal(learner_id=r.learner.id, learner_name=r.learner.full_name, learner_code=r.learner.learner_code,
                       goal_id=r.goal.id, goal_number=r.number, domain=r.goal.domain, statement=r.goal.statement,
                       status=r.status, latest=r.latest, target=r.target, unit=r.unit) for r in d.goals]
    # A drill-down lists named learners, so it is logged as a sensitive read.
    audit.record(db, user=user, action="analytics.drilldown", category=AuditCategory.ACCESS,
                 summary="Opened analytics drill-down list",
                 details={"metric": metric, "value": value, "kind": d.kind, "count": len(learners) + len(goals),
                          "school_year": f.school_year, "grade": f.grade, "section": f.section},
                 commit=True)
    return DrilldownRead(metric=metric, value=value, kind=d.kind, total=len(learners) + len(goals),
                         learners=learners, goals=goals)
