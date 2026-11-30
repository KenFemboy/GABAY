"""The 5-step learner journey shown at the top of every learner page (Stage 16).

    Report -> Findings -> Goals -> IEP -> Tracking

Each step is computed from existing records only (no new tables). States:
  not_started  nothing done for this step yet
  in_progress  work started, waiting on a person or on GABAY ("Reading..." for reports)
  needs_check  GABAY has something ready for a person to check
  done         the step is complete
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.assessment import Assessment
from app.models.extraction import ExtractionVersion
from app.models.iep import Iep
from app.models.learner import Learner
from app.models.progress import ProgressRecord
from app.services import extraction_service, matching_service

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
    statuses = list(db.scalars(select(Assessment.processing_status).where(Assessment.learner_id == learner.id)))
    read = sum(s in READ for s in statuses)
    reading = sum(s in READING for s in statuses)
    if read:
        report = Step("report", "done", f"{read} report(s) read", read)
    elif reading:
        report = Step("report", "in_progress", "Reading the report", reading)
    else:
        report = Step("report", "not_started", "No report yet")

    approved = extraction_service.approved_versions_for_learner(db, learner.id)
    if approved:
        findings = Step("findings", "done", "Findings approved", len(approved))
    elif read:
        findings = Step("findings", "needs_check", "Findings are ready to check", read)
    else:
        drafts = db.scalar(
            select(func.count(ExtractionVersion.id)).join(Assessment).where(Assessment.learner_id == learner.id)
        ) or 0
        findings = Step("findings", "in_progress" if drafts else "not_started", "Waiting for a report")

    selected = matching_service.selected_goals_for_learner(db, learner.id)
    if selected:
        goals = Step("goals", "done", f"{len(selected)} goal(s) chosen", len(selected))
    elif matching_service.latest_run(db, learner.id) is not None:
        goals = Step("goals", "needs_check", "Goal suggestions are ready")
    elif approved:
        goals = Step("goals", "in_progress", "Ready to choose goals")
    else:
        goals = Step("goals", "not_started", "Waiting for approved findings")

    year_ieps = list(db.scalars(
        select(Iep).where(Iep.learner_id == learner.id, Iep.school_year == learner.school_year)
    ))
    finalized = next((i for i in year_ieps if i.status == "finalized"), None)
    if finalized:
        iep = Step("iep", "done", f"IEP v{finalized.version_number} finalized")
    elif year_ieps:
        iep = Step("iep", "in_progress", "IEP draft not finished")
    else:
        iep = Step("iep", "not_started", "No IEP for this school year")

    if finalized:
        since = _today() - timedelta(days=RECENT_DAYS)
        recent = db.scalar(
            select(func.count(ProgressRecord.id)).where(
                ProgressRecord.learner_id == learner.id, ProgressRecord.recorded_on >= since)
        ) or 0
        tracking = (Step("tracking", "done", f"{recent} record(s) in the last {RECENT_DAYS} days", recent) if recent
                    else Step("tracking", "needs_check", f"No progress logged in the last {RECENT_DAYS} days"))
    else:
        tracking = Step("tracking", "not_started", "Starts when the IEP is finalized")

    steps = [report, findings, goals, iep, tracking]
    current = next((s.key for s in steps if s.state != "done"), None)
    return {"steps": [s.__dict__ for s in steps], "current": current}
