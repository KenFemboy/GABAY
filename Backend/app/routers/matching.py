"""Semantic goal matching API (Stage 8)."""

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.permissions import require_assessment_writers, require_learner_readers
from app.db.session import get_db
from app.models.audit import AuditCategory
from app.models.matching import GoalRecommendation, MatchingRun
from app.models.user import User
from app.schemas.matching import (
    AcceptStrongResult,
    GoalEdits,
    ManualAdd,
    NeedRead,
    RecommendationRead,
    RecommendationsView,
    RejectBody,
    RunDetail,
    RunList,
    RunOptions,
    RunRead,
    SelectedGoals,
)
from app.services import audit, learner_service, matching_service
from app.services.embedding_service import Embedder, EmbeddingUnavailable, embeddings_unavailable, get_embedder
from app.services.matching_service import MatchOptions

router = APIRouter(prefix="/api", tags=["matching"])


def rec_read(rec: GoalRecommendation) -> RecommendationRead:
    return RecommendationRead.model_validate(
        {
            **{k: getattr(rec, k) for k in RecommendationRead.model_fields if k not in ("goal_code", "goal_version", "strength")},
            "goal_code": rec.goal.code,
            "goal_version": rec.goal_version,
            "strength": matching_service.strength(rec),
        }
    )


def run_detail(db: Session, run: MatchingRun) -> RunDetail:
    by_finding: dict[int, list[GoalRecommendation]] = {}
    for rec in run.recommendations:
        by_finding.setdefault(rec.finding_id, []).append(rec)
    needs = []
    for need in matching_service.approved_needs(db, run.learner_id):
        needs.append(
            NeedRead(
                id=need.id,
                text=need.text,
                domain=need.domain,
                assessment_id=need.version.assessment_id,
                version_id=need.version_id,
                suggestions=[rec_read(r) for r in sorted(by_finding.get(need.id, []), key=lambda r: r.rank or 0)],
            )
        )
    return RunDetail(**RunRead.model_validate(run).model_dump(), needs=needs)


def _audit_rec(db: Session, user: User, rec: GoalRecommendation, action: str, summary: str,
               details: dict | None = None) -> None:
    """A staff decision on a (usually model-suggested) goal recommendation."""
    audit.record(db, user=user, action=action, category=AuditCategory.AI, summary=summary,
                 entity=("recommendation", rec.id), learner_id=rec.learner_id,
                 details={"goal_id": rec.goal_id, "goal_code": rec.goal.code if rec.goal else None,
                          "source": rec.source, "status": rec.status, "score": rec.score,
                          "rank": rec.rank, "model_version": rec.model_version, **(details or {})},
                 commit=True)


def _visible_rec(db: Session, rec_id: int, user: User) -> GoalRecommendation:
    rec = matching_service.get_recommendation(db, rec_id)
    learner_service.get_visible_learner(db, rec.learner_id, user)
    return rec


@router.post(
    "/learners/{learner_id}/matching-runs", response_model=RunDetail, status_code=status.HTTP_201_CREATED
)
def run_matching(
    learner_id: int,
    payload: RunOptions,
    db: Session = Depends(get_db),
    user: User = Depends(require_assessment_writers),
    embedder: Embedder = Depends(get_embedder),
) -> RunDetail:
    learner = learner_service.get_visible_learner(db, learner_id, user)
    defaults = MatchOptions.defaults()
    options = MatchOptions(
        top_k=payload.top_k or defaults.top_k,
        min_score=payload.min_score if payload.min_score is not None else defaults.min_score,
        same_domain=payload.same_domain,
        use_grade_band=payload.use_grade_band,
    )
    try:
        run = matching_service.run_matching(db, user, learner, options, embedder)
    except EmbeddingUnavailable as exc:
        db.rollback()
        raise embeddings_unavailable(exc) from exc
    audit.record(db, user=user, action="matching.run", category=AuditCategory.AI,
                 summary="Ran goal matching", entity=("matching_run", run.id), learner_id=learner.id,
                 details={"model": run.model, "model_version": run.model_version, "top_k": run.top_k,
                          "min_score": run.min_score, "same_domain": run.same_domain,
                          "need_count": run.need_count, "suggestion_count": len(run.recommendations)},
                 commit=True)
    return run_detail(db, run)


@router.get("/learners/{learner_id}/matching-runs", response_model=RunList)
def list_runs(learner_id: int, db: Session = Depends(get_db), user: User = Depends(require_learner_readers)):
    learner = learner_service.get_visible_learner(db, learner_id, user)
    return RunList(items=[RunRead.model_validate(r) for r in matching_service.list_runs(db, learner.id)])


@router.get("/matching-runs/{run_id}", response_model=RunDetail)
def get_run(run_id: int, db: Session = Depends(get_db), user: User = Depends(require_learner_readers)):
    run = matching_service.get_run(db, run_id)
    learner_service.get_visible_learner(db, run.learner_id, user)
    return run_detail(db, run)


@router.get("/learners/{learner_id}/recommendations/latest", response_model=RecommendationsView)
def latest_recommendations(
    learner_id: int, db: Session = Depends(get_db), user: User = Depends(require_learner_readers)
) -> RecommendationsView:
    learner = learner_service.get_visible_learner(db, learner_id, user)
    run = matching_service.latest_run(db, learner.id)
    return RecommendationsView(
        run=run_detail(db, run) if run else None,
        manual=[rec_read(r) for r in matching_service.manual_recommendations(db, learner.id)],
        selected=[rec_read(r) for r in matching_service.selected_goals_for_learner(db, learner.id)],
        approved_need_count=len(matching_service.approved_needs(db, learner.id)),
    )


@router.get("/learners/{learner_id}/selected-goals", response_model=SelectedGoals)
def selected_goals(learner_id: int, db: Session = Depends(get_db), user: User = Depends(require_learner_readers)):
    learner = learner_service.get_visible_learner(db, learner_id, user)
    return SelectedGoals(items=[rec_read(r) for r in matching_service.selected_goals_for_learner(db, learner.id)])


@router.post("/matching-runs/{run_id}/accept-strong", response_model=AcceptStrongResult)
def accept_strong(run_id: int, db: Session = Depends(get_db), user: User = Depends(require_assessment_writers)):
    """Accept all strong matches of a run in one step (the person can undo each one)."""
    run = matching_service.get_run(db, run_id)
    learner = learner_service.get_visible_learner(db, run.learner_id, user)
    picked = matching_service.accept_strong(db, user, run)
    audit.record(db, user=user, action="recommendation.accept_strong", category=AuditCategory.AI,
                 summary="Accepted all strong goal matches", entity=("matching_run", run.id), learner_id=learner.id,
                 details={"count": len(picked), "recommendation_ids": [r.id for r in picked],
                          "threshold": get_settings().match_strong_score},
                 commit=True)
    return AcceptStrongResult(accepted_ids=[r.id for r in picked])


@router.post("/recommendations/{rec_id}/accept", response_model=RecommendationRead)
def accept(rec_id: int, payload: GoalEdits, db: Session = Depends(get_db), user: User = Depends(require_assessment_writers)):
    rec = _visible_rec(db, rec_id, user)
    edits = payload.model_dump(exclude_unset=True)
    rec = matching_service.accept(db, user, rec, edits)
    _audit_rec(db, user, rec, "recommendation.accept", "Accepted goal recommendation", {"edited_fields": sorted(edits)})
    return rec_read(rec)


@router.patch("/recommendations/{rec_id}", response_model=RecommendationRead)
def edit(rec_id: int, payload: GoalEdits, db: Session = Depends(get_db), user: User = Depends(require_assessment_writers)):
    rec = _visible_rec(db, rec_id, user)
    edits = payload.model_dump(exclude_unset=True)
    rec = matching_service.edit(db, user, rec, edits)
    _audit_rec(db, user, rec, "recommendation.edit", "Edited accepted goal", {"edited_fields": sorted(edits)})
    return rec_read(rec)


@router.post("/recommendations/{rec_id}/reject", response_model=RecommendationRead)
def reject(rec_id: int, payload: RejectBody, db: Session = Depends(get_db), user: User = Depends(require_assessment_writers)):
    rec = _visible_rec(db, rec_id, user)
    rec = matching_service.reject(db, user, rec, payload.reason)
    _audit_rec(db, user, rec, "recommendation.reject", "Rejected goal recommendation",
               {"reason_given": bool(payload.reason)})
    return rec_read(rec)


@router.post("/recommendations/{rec_id}/reset", response_model=RecommendationRead)
def reset(rec_id: int, db: Session = Depends(get_db), user: User = Depends(require_assessment_writers)):
    rec = _visible_rec(db, rec_id, user)
    rec = matching_service.reset(db, rec)
    _audit_rec(db, user, rec, "recommendation.reset", "Reset goal recommendation decision")
    return rec_read(rec)


@router.post(
    "/learners/{learner_id}/recommendations",
    response_model=RecommendationRead,
    status_code=status.HTTP_201_CREATED,
)
def add_manual(
    learner_id: int, payload: ManualAdd, db: Session = Depends(get_db), user: User = Depends(require_assessment_writers)
):
    learner = learner_service.get_visible_learner(db, learner_id, user)
    edits = payload.model_dump(exclude_unset=True, exclude={"goal_id", "finding_id"})
    rec = matching_service.add_manual(db, user, learner, payload.goal_id, payload.finding_id, edits)
    _audit_rec(db, user, rec, "recommendation.manual_add", "Added goal manually",
               {"finding_id": payload.finding_id, "edited_fields": sorted(edits)})
    return rec_read(rec)


@router.delete("/recommendations/{rec_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_manual(rec_id: int, db: Session = Depends(get_db), user: User = Depends(require_assessment_writers)):
    rec = _visible_rec(db, rec_id, user)
    learner_id, goal_id = rec.learner_id, rec.goal_id
    matching_service.remove_manual(db, rec)
    audit.record(db, user=user, action="recommendation.manual_remove", category=AuditCategory.AI,
                 summary="Removed manually added goal", entity=("recommendation", rec_id),
                 learner_id=learner_id, details={"goal_id": goal_id}, commit=True)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
