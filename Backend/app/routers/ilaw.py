"""ILAW (daily learning activity log) and IEP goal alignment API (Stage 10)."""

from datetime import date

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.permissions import require_assessment_writers, require_learner_readers
from app.db.session import get_db
from app.models.audit import AuditCategory
from app.models.ilaw import IlawAlignment, IlawEntry
from app.models.learner import Learner
from app.models.user import User
from app.schemas.ilaw import (
    ActiveIep,
    ActiveIepRead,
    EntryCreate,
    EntryList,
    EntryRead,
    EntryUpdate,
    GoalChoice,
    GoalRef,
    LinkRead,
    PreviewGoal,
    PreviewResult,
    SuggestPreview,
)
from app.services import audit, ilaw_service, learner_service
from app.services import ilaw_alignment_service as alignment
from app.services.embedding_service import Embedder, EmbeddingUnavailable, get_embedder

router = APIRouter(prefix="/api", tags=["ilaw"])


def _entry(db: Session, entry_id: int, user: User) -> tuple[IlawEntry, Learner]:
    entry = ilaw_service.get_entry(db, entry_id)
    learner = learner_service.get_visible_learner(db, entry.learner_id, user)
    return entry, learner


def _link(db: Session, link_id: int, user: User) -> tuple[IlawAlignment, Learner]:
    link = alignment.get_link(db, link_id)
    learner = learner_service.get_visible_learner(db, link.entry.learner_id, user)
    return link, learner


def _audit_entry(db: Session, user: User, entry_id: int, learner_id: int, action: str, summary: str,
                 details: dict | None = None, category: AuditCategory = AuditCategory.CHANGE) -> None:
    audit.record(db, user=user, action=action, category=category, summary=summary,
                 entity=("ilaw_entry", entry_id), learner_id=learner_id, details=details, commit=True)


def _suggestion_details(entry: IlawEntry, error: str | None) -> dict:
    suggested = [a for a in entry.alignments if a.source != "manual"]
    return {"suggestion_count": len(suggested),
            "model_version": next((a.model_version for a in suggested if a.model_version), None),
            "suggestions_error": bool(error)}


def _audit_link(db: Session, user: User, link: IlawAlignment, learner_id: int, action: str, summary: str,
                details: dict | None = None) -> None:
    audit.record(db, user=user, action=action, category=AuditCategory.AI, summary=summary,
                 entity=("ilaw_entry", link.entry_id), learner_id=learner_id,
                 details={"link_id": link.id, "iep_goal_id": link.iep_goal_id, "source": link.source,
                          "status": link.status, "score": link.score, "model_version": link.model_version,
                          **(details or {})},
                 commit=True)


def _read(entry: IlawEntry, error: str | None = None) -> EntryRead:
    return EntryRead.model_validate(entry).model_copy(update={"suggestions_error": error})


@router.get("/learners/{learner_id}/ilaw/active-iep", response_model=ActiveIep)
def get_active_iep(learner_id: int, db: Session = Depends(get_db), user: User = Depends(require_learner_readers)):
    learner = learner_service.get_visible_learner(db, learner_id, user)
    iep = alignment.active_iep(db, learner)
    if iep is None:
        return ActiveIep(iep=None)
    return ActiveIep(
        iep=ActiveIepRead(
            id=iep.id, version_number=iep.version_number, school_year=iep.school_year,
            start_date=iep.start_date, end_date=iep.end_date,
            goals=[GoalRef.model_validate(g) for g in iep.goals],
        )
    )


@router.get("/learners/{learner_id}/ilaw", response_model=EntryList)
def list_entries(
    learner_id: int,
    date_from: date | None = Query(default=None, alias="from"),
    date_to: date | None = Query(default=None, alias="to"),
    goal: int | None = None,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    user: User = Depends(require_learner_readers),
) -> EntryList:
    learner = learner_service.get_visible_learner(db, learner_id, user)
    items, total = ilaw_service.list_entries(
        db, learner.id, date_from=date_from, date_to=date_to, iep_goal_id=goal, offset=offset, limit=limit
    )
    return EntryList(items=[_read(e) for e in items], total=total)


@router.post("/learners/{learner_id}/ilaw", response_model=EntryRead, status_code=status.HTTP_201_CREATED)
def create_entry(
    learner_id: int,
    payload: EntryCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_assessment_writers),
    embedder: Embedder = Depends(get_embedder),
) -> EntryRead:
    learner = learner_service.get_visible_learner(db, learner_id, user)
    entry, error = ilaw_service.create_entry(db, user, learner, payload.model_dump(), embedder)
    _audit_entry(db, user, entry.id, learner.id, "ilaw.create", "Logged ILAW activity",
                 {"activity_date": entry.activity_date.isoformat(), "iep_id": entry.iep_id,
                  **_suggestion_details(entry, error)})
    return _read(entry, error)


@router.post("/learners/{learner_id}/ilaw/suggest-preview", response_model=PreviewResult)
def suggest_preview(
    learner_id: int,
    payload: SuggestPreview,
    db: Session = Depends(get_db),
    user: User = Depends(require_assessment_writers),
    embedder: Embedder = Depends(get_embedder),
) -> PreviewResult:
    """Goals that fit what the teacher is typing, before anything is saved. Read-only: no score leaves the server."""
    learner = learner_service.get_visible_learner(db, learner_id, user)
    try:
        picked = alignment.preview(db, learner, payload.title, payload.description, embedder)
    except EmbeddingUnavailable:
        return PreviewResult(available=False, goals=[])
    return PreviewResult(available=True, goals=[PreviewGoal(iep_goal_id=i, strength=s) for i, s in picked])


@router.get("/ilaw/{entry_id}", response_model=EntryRead)
def get_entry(entry_id: int, db: Session = Depends(get_db), user: User = Depends(require_learner_readers)):
    return _read(_entry(db, entry_id, user)[0])


@router.patch("/ilaw/{entry_id}", response_model=EntryRead)
def update_entry(
    entry_id: int,
    payload: EntryUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_assessment_writers),
    embedder: Embedder = Depends(get_embedder),
) -> EntryRead:
    entry, learner = _entry(db, entry_id, user)
    changes = {
        k: v for k, v in payload.model_dump(exclude_unset=True).items()
        if v is not None or k in ("materials", "learner_response", "duration_minutes", "notes")
    }
    fields = audit.changed_fields(entry, changes)
    entry, error = ilaw_service.update_entry(db, entry, learner, changes, embedder)
    _audit_entry(db, user, entry.id, learner.id, "ilaw.update", "Edited ILAW activity", {"fields": fields})
    return _read(entry, error)


@router.delete("/ilaw/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_entry(entry_id: int, db: Session = Depends(get_db), user: User = Depends(require_assessment_writers)):
    entry, learner = _entry(db, entry_id, user)
    activity_date = entry.activity_date.isoformat()
    ilaw_service.delete_entry(db, entry)
    _audit_entry(db, user, entry_id, learner.id, "ilaw.delete", "Deleted ILAW activity",
                 {"activity_date": activity_date})
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/ilaw/{entry_id}/suggest", response_model=EntryRead)
def resuggest(
    entry_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_assessment_writers),
    embedder: Embedder = Depends(get_embedder),
) -> EntryRead:
    entry, learner = _entry(db, entry_id, user)
    entry, error = ilaw_service.resuggest(db, entry, learner, embedder)
    _audit_entry(db, user, entry.id, learner.id, "ilaw.suggest", "Re-ran goal suggestions",
                 _suggestion_details(entry, error), category=AuditCategory.AI)
    return _read(entry, error)


@router.post("/ilaw/{entry_id}/links", response_model=LinkRead, status_code=status.HTTP_201_CREATED)
def add_link(entry_id: int, payload: GoalChoice, db: Session = Depends(get_db), user: User = Depends(require_assessment_writers)):
    entry, learner = _entry(db, entry_id, user)
    link = alignment.add_manual(db, user, entry, learner, payload.iep_goal_id)
    _audit_link(db, user, link, learner.id, "ilaw.link_manual", "Linked activity to goal manually")
    return link


@router.post("/ilaw-links/{link_id}/confirm", response_model=LinkRead)
def confirm(link_id: int, db: Session = Depends(get_db), user: User = Depends(require_assessment_writers)):
    link, learner = _link(db, link_id, user)
    link = alignment.confirm(db, user, link)
    _audit_link(db, user, link, learner.id, "ilaw.link_confirm", "Confirmed goal link")
    return link


@router.post("/ilaw-links/{link_id}/reject", response_model=LinkRead)
def reject(link_id: int, db: Session = Depends(get_db), user: User = Depends(require_assessment_writers)):
    link, learner = _link(db, link_id, user)
    link = alignment.reject(db, user, link)
    _audit_link(db, user, link, learner.id, "ilaw.link_reject", "Rejected goal link")
    return link


@router.post("/ilaw-links/{link_id}/reset", status_code=status.HTTP_204_NO_CONTENT)
def reset(link_id: int, db: Session = Depends(get_db), user: User = Depends(require_assessment_writers)):
    link, learner = _link(db, link_id, user)
    entry_id, goal_id, source = link.entry_id, link.iep_goal_id, link.source
    alignment.reset(db, link)
    audit.record(db, user=user, action="ilaw.link_reset", category=AuditCategory.AI,
                 summary="Reset goal link decision", entity=("ilaw_entry", entry_id), learner_id=learner.id,
                 details={"link_id": link_id, "iep_goal_id": goal_id, "source": source}, commit=True)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/ilaw-links/{link_id}/change", response_model=LinkRead)
def change(link_id: int, payload: GoalChoice, db: Session = Depends(get_db), user: User = Depends(require_assessment_writers)):
    link, learner = _link(db, link_id, user)
    old_goal = link.iep_goal_id
    new = alignment.change(db, user, link, learner, payload.iep_goal_id)
    _audit_link(db, user, new, learner.id, "ilaw.link_change", "Changed linked goal", {"from_iep_goal_id": old_goal})
    return new
