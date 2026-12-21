"""Year-end evaluation API (Stage 12)."""

from collections.abc import Callable

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.errors import conflict
from app.core.permissions import require_assessment_writers, require_evaluation_finalizers, require_learner_readers
from app.db.session import get_db
from app.models.audit import AuditCategory
from app.models.evaluation import Evaluation, EvaluationStatus
from app.models.iep import Iep
from app.models.user import User
from app.schemas.evaluation import (
    EvaluationContent,
    EvaluationList,
    EvaluationRead,
    EvaluationSummary,
    GenerateBody,
    PreviewRead,
)
from app.services import audit, evaluation_document, evaluation_service, iep_document, learner_service
from app.services.evaluation_ai import EvaluationModel, OpenAIEvaluationModel

router = APIRouter(prefix="/api", tags=["evaluations"])


def get_model_factory() -> Callable[[], EvaluationModel]:
    """FastAPI dependency; tests override it with a fake model."""
    return OpenAIEvaluationModel


def _visible(db: Session, evaluation_id: int, user: User) -> Evaluation:
    evaluation = evaluation_service.get_evaluation(db, evaluation_id)
    learner_service.get_visible_learner(db, evaluation.learner_id, user)
    return evaluation


def _audit(db: Session, user: User, evaluation_id: int, learner_id: int, action: str, summary: str,
           details: dict | None = None, category: AuditCategory = AuditCategory.CHANGE) -> None:
    audit.record(db, user=user, action=action, category=category, summary=summary,
                 entity=("evaluation", evaluation_id), learner_id=learner_id, details=details, commit=True)


def _read(evaluation: Evaluation, fallback_reason: str | None = None) -> EvaluationRead:
    return EvaluationRead.model_validate(evaluation).model_copy(update={"fallback_reason": fallback_reason})


@router.get("/learners/{learner_id}/evaluations", response_model=EvaluationList)
def list_evaluations(learner_id: int, db: Session = Depends(get_db), user: User = Depends(require_learner_readers)):
    learner = learner_service.get_visible_learner(db, learner_id, user)
    return EvaluationList(items=[EvaluationSummary.model_validate(e) for e in evaluation_service.list_for_learner(db, learner.id)])


@router.get("/learners/{learner_id}/evaluations/preview", response_model=PreviewRead)
def preview(learner_id: int, db: Session = Depends(get_db), user: User = Depends(require_assessment_writers)):
    learner = learner_service.get_visible_learner(db, learner_id, user)
    evidence = evaluation_service.preview(db, learner)
    state = evaluation_service.ai_state()
    # Viewing the de-identified evidence package is a sensitive read. Only its hash and size are logged.
    audit.record(db, user=user, action="evaluation.preview", category=AuditCategory.ACCESS,
                 summary="Previewed evaluation evidence", entity=("learner", learner.id), learner_id=learner.id,
                 details={"evidence_hash": evidence.hash, "evidence_count": len(evidence.ids),
                          "ai_enabled": state["enabled"], "ai_configured": state["configured"]},
                 commit=True)
    return PreviewRead(
        ai_enabled=state["enabled"], ai_configured=state["configured"], evidence_hash=evidence.hash,
        evidence_count=len(evidence.ids), package=evidence.package, sent_to="OpenAI (only when you click Generate draft)",
    )


@router.post("/learners/{learner_id}/evaluations/generate", response_model=EvaluationRead, status_code=status.HTTP_201_CREATED)
def generate(
    learner_id: int,
    payload: GenerateBody,
    db: Session = Depends(get_db),
    user: User = Depends(require_assessment_writers),
    model_factory: Callable[[], EvaluationModel] = Depends(get_model_factory),
) -> EvaluationRead:
    learner = learner_service.get_visible_learner(db, learner_id, user)
    evaluation, fallback = evaluation_service.generate_draft(db, user, learner, model_factory, payload.evidence_hash)
    details = {"outcome": "fallback" if fallback else "ai_draft", "evidence_hash": evaluation.evidence_hash,
               "evidence_count": len(evaluation.evidence_ids or []), "school_year": evaluation.school_year}
    if fallback:
        invalid = fallback.startswith("The AI draft did not pass")
        details["fallback_code"] = "invalid_response" if invalid else "ai_unavailable"
        if not invalid:  # service errors (rate limit, timeout, HTTP status) hold no learner text
            details["error_message"] = fallback
        summary = "AI draft failed; manual draft started"
    else:
        details.update(model=evaluation.model, prompt_version=evaluation.prompt_version,
                       warning_count=len(evaluation.validation_warnings or []))
        summary = "Generated AI evaluation draft"
    _audit(db, user, evaluation.id, learner.id, "evaluation.ai_generate", summary, details, category=AuditCategory.AI)
    return _read(evaluation, fallback)


@router.post("/learners/{learner_id}/evaluations/manual", response_model=EvaluationRead, status_code=status.HTTP_201_CREATED)
def manual(learner_id: int, db: Session = Depends(get_db), user: User = Depends(require_assessment_writers)):
    learner = learner_service.get_visible_learner(db, learner_id, user)
    evaluation = evaluation_service.create_manual(db, user, learner)
    _audit(db, user, evaluation.id, learner.id, "evaluation.manual", "Started manual evaluation draft",
           {"school_year": evaluation.school_year, "evidence_count": len(evaluation.evidence_ids or [])})
    return _read(evaluation)


@router.get("/evaluations/{evaluation_id}", response_model=EvaluationRead)
def get_evaluation(evaluation_id: int, db: Session = Depends(get_db), user: User = Depends(require_learner_readers)):
    return _read(_visible(db, evaluation_id, user))


@router.get("/evaluations/{evaluation_id}/document")
def document(evaluation_id: int, db: Session = Depends(get_db), user: User = Depends(require_learner_readers)) -> Response:
    """Word copy of a finalized evaluation, for anyone who may open the learner. Every download is logged."""
    evaluation = evaluation_service.get_evaluation(db, evaluation_id)
    learner = learner_service.get_visible_learner(db, evaluation.learner_id, user)
    if evaluation.status != EvaluationStatus.FINALIZED.value:
        raise conflict("evaluation_not_finalized", "Finalize the evaluation before downloading it.")
    content = evaluation_document.build_evaluation_docx(evaluation, learner, db.get(Iep, evaluation.iep_id))
    _audit(db, user, evaluation.id, learner.id, "evaluation.download", "Downloaded year-end evaluation document",
           {"school_year": evaluation.school_year, "format": "docx"}, category=AuditCategory.ACCESS)
    return Response(
        content=content,
        media_type=iep_document.DOCX_MIME,
        headers={
            "Content-Disposition": f'attachment; filename="{evaluation_document.filename(evaluation, learner)}"',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.patch("/evaluations/{evaluation_id}", response_model=EvaluationRead)
def update(evaluation_id: int, payload: EvaluationContent, db: Session = Depends(get_db), user: User = Depends(require_assessment_writers)):
    evaluation = _visible(db, evaluation_id, user)
    content = payload.model_dump(mode="json")
    before = evaluation.content or {}
    sections = sorted(k for k in content if content.get(k) != before.get(k))
    evaluation = evaluation_service.update(db, evaluation, content)
    _audit(db, user, evaluation.id, evaluation.learner_id, "evaluation.update", "Edited evaluation draft",
           {"sections": sections})
    return _read(evaluation)


@router.post("/evaluations/{evaluation_id}/finalize", response_model=EvaluationRead)
def finalize(evaluation_id: int, db: Session = Depends(get_db), user: User = Depends(require_evaluation_finalizers)):
    evaluation = _visible(db, evaluation_id, user)
    evaluation = evaluation_service.finalize(db, user, evaluation)
    _audit(db, user, evaluation.id, evaluation.learner_id, "evaluation.finalize", "Finalized evaluation",
           {"source": evaluation.source, "school_year": evaluation.school_year, "model": evaluation.model},
           category=AuditCategory.APPROVAL)
    return _read(evaluation)


@router.delete("/evaluations/{evaluation_id}", status_code=status.HTTP_204_NO_CONTENT)
def discard(evaluation_id: int, db: Session = Depends(get_db), user: User = Depends(require_assessment_writers)):
    evaluation = _visible(db, evaluation_id, user)
    learner_id, source = evaluation.learner_id, evaluation.source
    evaluation_service.discard(db, evaluation)
    _audit(db, user, evaluation_id, learner_id, "evaluation.discard", "Discarded evaluation draft", {"source": source})
    return Response(status_code=status.HTTP_204_NO_CONTENT)
