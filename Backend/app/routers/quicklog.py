"""Teacher quick log (Stage 16 Phase 2): one form -> activity (ILAW) + goal link + progress record."""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.errors import conflict
from app.core.permissions import require_assessment_writers
from app.db.session import get_db
from app.models.audit import AuditCategory
from app.models.progress import EvidenceType
from app.models.user import User
from app.routers.ilaw import _read as entry_read
from app.schemas.ilaw import Description, Duration, EntryRead, Title, _opt
from app.schemas.progress import RecordRead
from app.services import audit, ilaw_service, learner_service, progress_service
from app.services import ilaw_alignment_service as alignment
from app.services.embedding_service import Embedder, get_embedder

router = APIRouter(prefix="/api", tags=["quick-log"])


class QuickLogCreate(BaseModel):
    activity_date: date
    title: Title
    description: Description
    learner_response: _opt(5000) = None
    duration_minutes: Duration | None = None
    iep_goal_id: int
    evidence_type: EvidenceType = EvidenceType.PROBE
    value: Annotated[float, Field(ge=-1000000, le=1000000)] | None = None
    out_of: Annotated[float, Field(ge=0, le=1000)] | None = None
    correct: Annotated[float, Field(ge=0, le=10000)] | None = None
    total: Annotated[float, Field(gt=0, le=10000)] | None = None
    note: _opt(5000) = None


class QuickLogResult(BaseModel):
    entry: EntryRead
    record: RecordRead


@router.post("/learners/{learner_id}/quick-log", response_model=QuickLogResult, status_code=status.HTTP_201_CREATED)
def quick_log(
    learner_id: int,
    payload: QuickLogCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_assessment_writers),
    embedder: Embedder = Depends(get_embedder),
) -> QuickLogResult:
    learner = learner_service.get_visible_learner(db, learner_id, user)
    iep = alignment.active_iep(db, learner)
    if iep is None:
        raise conflict("no_active_iep", "Finalize the learner's IEP before logging the week.")
    progress = {
        "evidence_type": payload.evidence_type.value, "iep_goal_id": payload.iep_goal_id,
        "recorded_on": payload.activity_date, "value": payload.value, "out_of": payload.out_of,
        "correct": payload.correct, "total": payload.total, "note": payload.note,
    }
    progress = {k: v for k, v in progress.items() if v is not None}
    # Check the measured value first, so a bad value never leaves a half-saved log.
    progress_service.validate(iep, dict(progress))

    entry_data = payload.model_dump(include={"activity_date", "title", "description", "learner_response",
                                             "duration_minutes"})
    entry_data.update(materials=None, notes=None)
    entry, error = ilaw_service.create_entry(db, user, learner, entry_data, embedder)
    try:
        suggested = next((a for a in entry.alignments if a.iep_goal_id == payload.iep_goal_id), None)
        link = (alignment.confirm(db, user, suggested) if suggested
                else alignment.add_manual(db, user, entry, learner, payload.iep_goal_id))
        record = progress_service.create(db, user, learner, {**progress, "ilaw_entry_id": entry.id})
    except Exception:
        db.rollback()
        ilaw_service.delete_entry(db, db.merge(entry))
        raise

    ctx = {"learner_id": learner.id}
    audit.record(db, user=user, action="ilaw.create", category=AuditCategory.CHANGE, summary="Logged ILAW activity",
                 entity=("ilaw_entry", entry.id), details={"activity_date": entry.activity_date.isoformat(),
                                                          "quick_log": True}, **ctx)
    audit.record(db, user=user, action="ilaw.link_confirm" if suggested else "ilaw.link_manual",
                 category=AuditCategory.AI, summary="Linked activity to goal (quick log)",
                 entity=("ilaw_entry", entry.id), details={"iep_goal_id": link.iep_goal_id, "source": link.source}, **ctx)
    audit.record(db, user=user, action="progress.create", category=AuditCategory.CHANGE, summary="Added progress record",
                 entity=("progress_record", record.id),
                 details={"evidence_type": record.evidence_type, "iep_goal_id": record.iep_goal_id,
                          "unit": record.unit, "quick_log": True}, commit=True, **ctx)
    db.refresh(entry)
    return QuickLogResult(entry=entry_read(entry, error), record=RecordRead.model_validate(record))
