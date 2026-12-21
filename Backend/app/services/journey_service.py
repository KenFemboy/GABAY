"""The 5-step learner journey shown at the top of every learner page (Stage 16).

    Report -> Findings -> Goals -> IEP -> Tracking

Each step is computed from existing records only (no new tables). States:
  not_started  nothing done for this step yet
  in_progress  work started, waiting on a person or on GABAY ("Reading..." for reports)
  needs_check  GABAY has something ready for a person to check
  done         the step is complete
"""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.assessment import Assessment
from app.models.extraction import ExtractionVersion
from app.models.iep import Iep
from app.models.learner import Learner, LearnerStatus
from app.models.matching import GoalRecommendation, MatchingRun, RecommendationSource, RecommendationStatus
from app.models.progress import ProgressRecord
from app.models.user import Role

STEPS = ("report", "findings", "goals", "iep", "tracking")
RECENT_DAYS = 30
READ = {"processed", "needs_review", "finalized"}
READING = {"uploaded", "processing"}


@dataclass
class Step:
    key: str
    state: str
    detail: str  # short English hint; the frontend translates by key + state
    count: int = 0


def _today() -> date:
    return date.today()


def journey(db: Session, learner: Learner) -> dict:
    """The five steps of one learner: {"steps": [...], "current": key of the next step or None}."""
    found = journeys(db, [learner])[learner.id]
    return {"steps": found["steps"], "current": found["current"]}


def _by_learner(rows) -> dict[int, list]:
    groups: dict[int, list] = defaultdict(list)
    for row in rows:
        groups[row.learner_id].append(row)
    return groups


def journeys(db: Session, learners: Sequence[Learner]) -> dict[int, dict]:
    """``journey`` for many learners at once, with a fixed number of queries.

    Each value also has ``report_id`` (the report to check) and ``iep_id`` (the draft to finish),
    so a list can link straight to the next piece of work.
    """
    ids = [lr.id for lr in learners]
    if not ids:
        return {}
    reports = _by_learner(db.execute(
        select(Assessment.learner_id, Assessment.id, Assessment.processing_status).where(Assessment.learner_id.in_(ids))
        .order_by(Assessment.assessment_date.desc(), Assessment.id.desc())))
    findings = _by_learner(db.execute(
        select(Assessment.learner_id, ExtractionVersion.assessment_id, ExtractionVersion.status)
        .join(Assessment, Assessment.id == ExtractionVersion.assessment_id).where(Assessment.learner_id.in_(ids))))
    runs = _by_learner(db.execute(
        select(MatchingRun.learner_id, MatchingRun.id).where(MatchingRun.learner_id.in_(ids))
        .order_by(MatchingRun.created_at.desc(), MatchingRun.id.desc())))
    accepted = _by_learner(db.execute(
        select(GoalRecommendation.learner_id, GoalRecommendation.run_id, GoalRecommendation.source,
               GoalRecommendation.goal_version_id)
        .where(GoalRecommendation.learner_id.in_(ids), GoalRecommendation.status == RecommendationStatus.ACCEPTED.value)))
    ieps = _by_learner(db.execute(
        select(Iep.learner_id, Iep.id, Iep.school_year, Iep.status, Iep.version_number)
        .where(Iep.learner_id.in_(ids)).order_by(Iep.id)))
    recent = dict(db.execute(
        select(ProgressRecord.learner_id, func.count(ProgressRecord.id))
        .where(ProgressRecord.learner_id.in_(ids), ProgressRecord.recorded_on >= _today() - timedelta(days=RECENT_DAYS))
        .group_by(ProgressRecord.learner_id)).all())

    result = {}
    for lr in learners:
        year_ieps = [i for i in ieps[lr.id] if i.school_year == lr.school_year]
        approved = {v.assessment_id for v in findings[lr.id] if v.status == "approved"}
        read = [r.id for r in reports[lr.id] if r.processing_status in READ]
        latest_run = runs[lr.id][0].id if runs[lr.id] else None
        # Chosen goals: accepted in the LATEST run, or added by hand (matching_service.selected_goals_for_learner).
        selected = {r.goal_version_id for r in accepted[lr.id]
                    if r.source == RecommendationSource.MANUAL.value or (r.run_id is not None and r.run_id == latest_run)}
        steps = _steps(
            read=len(read), reading=sum(r.processing_status in READING for r in reports[lr.id]),
            approved=sum(v.status == "approved" for v in findings[lr.id]), drafts=len(findings[lr.id]),
            selected=len(selected), has_run=latest_run is not None, year_ieps=year_ieps, recent=recent.get(lr.id, 0),
        )
        result[lr.id] = {
            "steps": [s.__dict__ for s in steps],
            "current": next((s.key for s in steps if s.state != "done"), None),
            "report_id": next((i for i in read if i not in approved), None),
            "iep_id": next((i.id for i in year_ieps if i.status == "draft"), None),
        }
    return result


def _steps(*, read: int, reading: int, approved: int, drafts: int, selected: int, has_run: bool, year_ieps: list,
           recent: int) -> list[Step]:
    """The rules themselves, from plain counts."""
    if read:
        report = Step("report", "done", f"{read} report(s) read", read)
    elif reading:
        report = Step("report", "in_progress", "Reading the report", reading)
    else:
        report = Step("report", "not_started", "No report yet")

    if approved:
        findings = Step("findings", "done", "Findings approved", approved)
    elif read:
        findings = Step("findings", "needs_check", "Findings are ready to check", read)
    else:
        findings = Step("findings", "in_progress" if drafts else "not_started", "Waiting for a report")

    if selected:
        goals = Step("goals", "done", f"{selected} goal(s) chosen", selected)
    elif has_run:
        goals = Step("goals", "needs_check", "Goal suggestions are ready")
    elif approved:
        goals = Step("goals", "in_progress", "Ready to choose goals")
    else:
        goals = Step("goals", "not_started", "Waiting for approved findings")

    finalized = next((i for i in year_ieps if i.status == "finalized"), None)
    if finalized:
        iep = Step("iep", "done", f"IEP v{finalized.version_number} finalized")
    elif year_ieps:
        iep = Step("iep", "in_progress", "IEP draft not finished")
    else:
        iep = Step("iep", "not_started", "No IEP for this school year")

    if not finalized:
        tracking = Step("tracking", "not_started", "Starts when the IEP is finalized")
    elif recent:
        tracking = Step("tracking", "done", f"{recent} record(s) in the last {RECENT_DAYS} days", recent)
    else:
        tracking = Step("tracking", "needs_check", f"No progress logged in the last {RECENT_DAYS} days")
    return [report, findings, goals, iep, tracking]


# --- What to do next --------------------------------------------------------------------------

# (step, its state) -> (action, the role that does it). Who does what: FRONTEND_DESIGN_GUIDE section 1.
# Listed in the order used by "needs my action" sorting. Everything else is waiting or finished.
NEXT_ACTIONS: dict[tuple[str, str], tuple[str, str]] = {
    ("findings", "needs_check"): ("check_findings", Role.SNED_COORDINATOR.value),
    ("goals", "needs_check"): ("choose_goals", Role.SNED_COORDINATOR.value),
    ("goals", "in_progress"): ("choose_goals", Role.SNED_COORDINATOR.value),
    ("iep", "in_progress"): ("continue_iep", Role.SNED_COORDINATOR.value),
    ("iep", "not_started"): ("start_iep", Role.SNED_COORDINATOR.value),
    ("tracking", "needs_check"): ("log_week", Role.TEACHER.value),
    ("report", "not_started"): ("add_report", Role.SNED_COORDINATOR.value),
}
ACTION_ORDER = {action: n for n, action in enumerate(dict.fromkeys(a for a, _ in NEXT_ACTIONS.values()))}


def current_state(found: dict) -> str:
    return next((s["state"] for s in found["steps"] if s["key"] == found["current"]), "done")


def next_action(learner: Learner, found: dict, role: str) -> dict | None:
    """{"key", "to"} when this learner needs something from ``role``, else None. ``found`` is from ``journeys``."""
    if learner.status != LearnerStatus.ACTIVE.value or found["current"] is None:
        return None
    action, doer = NEXT_ACTIONS.get((found["current"], current_state(found)), (None, None))
    if action is None or doer != role:
        return None
    base = f"/learners/{learner.id}"
    to = {
        "check_findings": f"{base}/assessments/{found['report_id']}/check",
        "choose_goals": f"{base}/goals",
        "continue_iep": f"{base}/ieps/{found['iep_id']}" if found["iep_id"] else f"{base}?tab=iep",
        "start_iep": f"{base}?tab=iep",
        "log_week": f"{base}/log",
        "add_report": f"{base}/reports/new",
    }[action]
    return {"key": action, "to": to}
