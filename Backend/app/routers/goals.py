"""Goal bank API (Stage 7). Only the SNED Coordinator manages goals and taxonomy."""

from dataclasses import asdict

from fastapi import APIRouter, Depends, File, Query, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.permissions import require_goal_managers, require_learner_readers
from app.db.session import get_db
from app.models.audit import AuditCategory
from app.models.goal import Goal, GoalEmbedding, GoalStatus, GradeBand, MeasurementMethod
from app.models.user import Role, User
from app.schemas.goal import (
    DomainCreate,
    DomainRead,
    DomainUpdate,
    GoalCounts,
    GoalCreate,
    GoalDetail,
    GoalList,
    GoalRead,
    GoalUpdate,
    GoalUpdateResult,
    ImportPreview,
    ImportResult,
    ImportRowRead,
    IndexStatusRead,
    ReindexResult,
    SearchHitRead,
    SearchResult,
    SkillCreate,
    SkillRead,
    SkillUpdate,
    TaxonomyRead,
)
from app.services import app_settings_service, audit, embedding_service, goal_import_service, goal_service
from app.services.embedding_service import Embedder, EmbeddingUnavailable, get_embedder

router = APIRouter(prefix="/api", tags=["goals"])


def _audit(db: Session, user: User, entity: tuple[str, int], action: str, summary: str,
           details: dict | None = None) -> None:
    audit.record(db, user=user, action=action, category=AuditCategory.CHANGE, summary=summary,
                 entity=entity, details=details, commit=True)


def _is_manager(user: User) -> bool:
    return user.role == Role.SNED_COORDINATOR.value


def _can_activate(goal: Goal, user: User | None, second_person: bool) -> bool:
    return user is not None and _is_manager(user) and goal_service.may_activate(goal, user, second_person)


def _goal_read(goal: Goal, user: User | None = None, second_person: bool = False) -> GoalRead:
    return GoalRead(**GoalRead.model_validate(goal).model_dump(exclude={"in_use", "can_activate"}),
                    in_use=goal_service.is_used(goal.current_version),
                    can_activate=_can_activate(goal, user, second_person))


def _goal_detail(db: Session, goal: Goal, model: str, user: User) -> GoalDetail:
    settings_model = model
    row = db.scalar(
        select(GoalEmbedding).where(
            GoalEmbedding.goal_version_id == goal.current_version_id, GoalEmbedding.model == settings_model
        )
    )
    indexed = row is not None and row.text_hash == embedding_service.text_hash(
        embedding_service.embedding_text(goal.current_version)
    )
    base = GoalDetail.model_validate(goal).model_dump(exclude={"in_use", "indexed", "can_activate"})
    return GoalDetail(**base, in_use=goal_service.is_used(goal.current_version), indexed=indexed,
                      can_activate=_can_activate(goal, user, app_settings_service.second_person_review(db)))


# --- Taxonomy ------------------------------------------------------------------


@router.get("/goal-taxonomy", response_model=TaxonomyRead)
def get_taxonomy(db: Session = Depends(get_db), user: User = Depends(require_learner_readers)) -> TaxonomyRead:
    manager = _is_manager(user)
    domains = goal_service.list_domains(db, include_inactive=manager)
    out = []
    for d in domains:
        data = DomainRead.model_validate(d)
        if not manager:
            data.skills = [s for s in data.skills if s.is_active]
        out.append(data)
    return TaxonomyRead(domains=out)


@router.post("/goal-taxonomy/domains", response_model=DomainRead, status_code=status.HTTP_201_CREATED)
def create_domain(payload: DomainCreate, db: Session = Depends(get_db), user: User = Depends(require_goal_managers)):
    domain = goal_service.create_domain(db, payload.model_dump())
    _audit(db, user, ("goal_domain", domain.id), "taxonomy.domain_create", "Created goal domain", {"code": domain.code})
    return domain


@router.patch("/goal-taxonomy/domains/{domain_id}", response_model=DomainRead)
def update_domain(
    domain_id: int, payload: DomainUpdate, db: Session = Depends(get_db), user: User = Depends(require_goal_managers)
):
    domain = goal_service.get_domain(db, domain_id)
    changes = {k: v for k, v in payload.model_dump(exclude_unset=True).items() if v is not None or k == "description"}
    fields = audit.changed_fields(domain, changes)
    domain = goal_service.update_domain(db, domain, changes)
    _audit(db, user, ("goal_domain", domain.id), "taxonomy.domain_update", "Updated goal domain",
           {"code": domain.code, "fields": fields})
    return domain


@router.post("/goal-taxonomy/skills", response_model=SkillRead, status_code=status.HTTP_201_CREATED)
def create_skill(payload: SkillCreate, db: Session = Depends(get_db), user: User = Depends(require_goal_managers)):
    skill = goal_service.create_skill(db, payload.model_dump())
    _audit(db, user, ("goal_skill", skill.id), "taxonomy.skill_create", "Created goal skill", {"code": skill.code})
    return skill


@router.patch("/goal-taxonomy/skills/{skill_id}", response_model=SkillRead)
def update_skill(
    skill_id: int, payload: SkillUpdate, db: Session = Depends(get_db), user: User = Depends(require_goal_managers)
):
    skill = goal_service.get_skill(db, skill_id)
    changes = {k: v for k, v in payload.model_dump(exclude_unset=True).items() if v is not None or k == "description"}
    fields = audit.changed_fields(skill, changes)
    skill = goal_service.update_skill(db, skill, changes)
    _audit(db, user, ("goal_skill", skill.id), "taxonomy.skill_update", "Updated goal skill",
           {"code": skill.code, "fields": fields})
    return skill


# --- Index / search (declared before /goals/{goal_id}) ---------------------------


@router.get("/goals/index-status", response_model=IndexStatusRead)
def get_index_status(
    db: Session = Depends(get_db),
    _: User = Depends(require_goal_managers),
    embedder: Embedder = Depends(get_embedder),
) -> IndexStatusRead:
    return IndexStatusRead(**asdict(embedding_service.index_status(db, embedder.model)))


@router.post("/goals/reindex", response_model=ReindexResult)
def reindex_goals(
    db: Session = Depends(get_db),
    user: User = Depends(require_goal_managers),
    embedder: Embedder = Depends(get_embedder),
) -> ReindexResult:
    try:
        result = embedding_service.reindex(db, embedder)
    except EmbeddingUnavailable as exc:
        db.rollback()
        raise embedding_service.embeddings_unavailable(exc) from exc
    status_ = IndexStatusRead(**asdict(embedding_service.index_status(db, embedder.model)))
    audit.record(db, user=user, action="goals.reindex", category=AuditCategory.CHANGE,
                 summary="Rebuilt goal bank index",
                 details={"model": embedder.model, **{k: v for k, v in result.items() if isinstance(v, int)}},
                 commit=True)
    return ReindexResult(**result, status=status_)


@router.get("/goals/search", response_model=SearchResult)
def search_goals(
    q: str = Query(min_length=3, max_length=500),
    k: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
    _: User = Depends(require_learner_readers),
    embedder: Embedder = Depends(get_embedder),
) -> SearchResult:
    try:
        hits = embedding_service.search(db, q, embedder, k)
    except EmbeddingUnavailable as exc:
        raise embedding_service.embeddings_unavailable(exc) from exc
    return SearchResult(items=[SearchHitRead(goal=_goal_read(h.goal), score=round(h.score, 4)) for h in hits])


# --- Goals -------------------------------------------------------------------------


@router.get("/goals", response_model=GoalList)
def list_goals(
    status_: GoalStatus | None = Query(default=None, alias="status"),
    domain: int | None = None,
    skill: int | None = None,
    grade_band: GradeBand | None = None,
    method: MeasurementMethod | None = None,
    q: str | None = Query(default=None, max_length=100),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    counts: bool = Query(default=False, description="Also count goals per area and per status (goal bank)"),
    db: Session = Depends(get_db),
    user: User = Depends(require_learner_readers),
) -> GoalList:
    filters = {
        "status": status_.value if status_ else None,
        "domain_id": domain,
        "skill_id": skill,
        "grade_band": grade_band.value if grade_band else None,
        "method": method.value if method else None,
        "q": q,
    }
    manager = _is_manager(user)
    items, total = goal_service.list_goals(db, manager=manager, offset=offset, limit=limit, **filters)
    second_person = app_settings_service.second_person_review(db)
    tallies = GoalCounts(**goal_service.goal_counts(db, manager=manager, **filters)) if counts else None
    return GoalList(items=[_goal_read(g, user, second_person) for g in items], total=total, counts=tallies)


# --- Import from a spreadsheet -------------------------------------------------------------


def _row_read(row: goal_import_service.Row) -> ImportRowRead:
    return ImportRowRead(
        row=row.line, statement=row.statement,
        area=row.domain.name if row.domain else row.values["area"],
        skill=row.skill.name if row.skill else row.values["skill"],
        measurement_method=row.measurement_method, target_value=row.target_value,
        target_unit=row.target_unit, grade_band=row.grade_band, errors=row.errors,
    )


@router.get("/goals/import/template")
def import_template(db: Session = Depends(get_db), user: User = Depends(require_goal_managers)) -> Response:
    return Response(
        content=goal_import_service.template(db),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="gabay-goals-template.csv"'},
    )


@router.post("/goals/import/preview", response_model=ImportPreview)
def import_preview(
    file: UploadFile = File(..., description="CSV with the template's columns, at most 500 goals"),
    db: Session = Depends(get_db),
    user: User = Depends(require_goal_managers),
) -> ImportPreview:
    """Checks every row; changes nothing."""
    rows = goal_import_service.preview(db, file.file.read(goal_import_service.MAX_BYTES + 1))
    ready = sum(1 for r in rows if r.ok)
    return ImportPreview(rows=[_row_read(r) for r in rows], ready=ready, with_problems=len(rows) - ready,
                         limit=goal_import_service.MAX_ROWS)


@router.post("/goals/import", response_model=ImportResult, status_code=status.HTTP_201_CREATED)
def import_goals(
    file: UploadFile = File(..., description="The same CSV as the preview"),
    db: Session = Depends(get_db),
    user: User = Depends(require_goal_managers),
) -> ImportResult:
    """Adds the good rows as goals waiting for review, in one transaction with one audit entry."""
    goals, skipped = goal_import_service.import_goals(db, user, file.file.read(goal_import_service.MAX_BYTES + 1))
    audit.record(db, user=user, action="goal.import", category=AuditCategory.CHANGE,
                 summary=f"Imported {len(goals)} goals from a spreadsheet", entity=("goal", None),
                 details={"rows": len(goals), "skipped": len(skipped)}, commit=True)
    return ImportResult(imported=len(goals), skipped=len(skipped), codes=[g.code for g in goals])


@router.get("/goals/{goal_id}", response_model=GoalDetail)
def get_goal(
    goal_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_learner_readers),
    embedder: Embedder = Depends(get_embedder),
):
    return _goal_detail(db, goal_service.get_goal(db, goal_id, manager=_is_manager(user)), embedder.model, user)


@router.post("/goals", response_model=GoalDetail, status_code=status.HTTP_201_CREATED)
def create_goal(
    payload: GoalCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_goal_managers),
    embedder: Embedder = Depends(get_embedder),
):
    data = payload.model_dump(exclude={"code"})
    data = {k: (v.value if hasattr(v, "value") else v) for k, v in data.items()}
    goal = goal_service.create_goal(db, user, data, code=payload.code)
    _audit(db, user, ("goal", goal.id), "goal.create", "Created goal", {"code": goal.code})
    return _goal_detail(db, goal, embedder.model, user)


@router.patch("/goals/{goal_id}", response_model=GoalUpdateResult)
def update_goal(
    goal_id: int,
    payload: GoalUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_goal_managers),
    embedder: Embedder = Depends(get_embedder),
):
    goal = goal_service.get_goal(db, goal_id, manager=True)
    changes = {
        k: (v.value if hasattr(v, "value") else v)
        for k, v in payload.model_dump(exclude_unset=True).items()
        if v is not None or k in ("criterion", "change_note")
    }
    fields = sorted(changes)
    goal, new_version = goal_service.update_goal(db, user, goal, changes)
    _audit(db, user, ("goal", goal.id), "goal.update", "Updated goal",
           {"code": goal.code, "fields": fields, "new_version": new_version,
            "version_number": goal.current_version.version_number if goal.current_version else None})
    return GoalUpdateResult(goal=_goal_detail(db, goal, embedder.model, user), new_version=new_version)


@router.post("/goals/{goal_id}/activate", response_model=GoalDetail)
def activate_goal(
    goal_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_goal_managers),
    embedder: Embedder = Depends(get_embedder),
):
    goal = goal_service.get_goal(db, goal_id, manager=True)
    goal = goal_service.activate(db, goal, user)
    _audit(db, user, ("goal", goal.id), "goal.activate", "Activated goal", {"code": goal.code})
    return _goal_detail(db, goal, embedder.model, user)


@router.post("/goals/{goal_id}/archive", response_model=GoalDetail)
def archive_goal(
    goal_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_goal_managers),
    embedder: Embedder = Depends(get_embedder),
):
    goal = goal_service.get_goal(db, goal_id, manager=True)
    goal = goal_service.archive(db, goal)
    _audit(db, user, ("goal", goal.id), "goal.archive", "Archived goal", {"code": goal.code})
    return _goal_detail(db, goal, embedder.model, user)


@router.delete("/goals/{goal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_goal(goal_id: int, db: Session = Depends(get_db), user: User = Depends(require_goal_managers)) -> Response:
    goal = goal_service.get_goal(db, goal_id, manager=True)
    code = goal.code
    goal_service.delete_goal(db, goal)
    _audit(db, user, ("goal", goal_id), "goal.delete", "Deleted goal", {"code": code})
    return Response(status_code=status.HTTP_204_NO_CONTENT)
