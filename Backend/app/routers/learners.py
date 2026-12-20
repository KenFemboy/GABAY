from typing import Literal

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.permissions import require_learner_editors, require_learner_readers
from app.db.session import get_db
from app.models.audit import AuditCategory
from app.models.learner import GradeLevel, Learner, LearnerAssignment, LearnerStatus
from app.models.user import User
from app.schemas.learner import (
    AssignmentCreate,
    AssignmentRead,
    LearnerCreate,
    LearnerList,
    LearnerListItem,
    LearnerRead,
    LearnerSummary,
    LearnerUpdate,
)
from app.services import audit, learner_list_service, learner_service

router = APIRouter(prefix="/api/learners", tags=["learners"])

LEARNER_VIEW_DEDUPE_MINUTES = 5


@router.get("", response_model=LearnerList)
def list_learners(
    search: str | None = Query(default=None, max_length=100),
    grade_level: GradeLevel | None = None,
    section: str | None = Query(default=None, max_length=50),
    school_year: str | None = Query(default=None, max_length=16),
    status_filter: LearnerStatus | None = Query(default=None, alias="status"),
    adviser: int | None = Query(default=None, ge=1),
    step: Literal["report", "findings", "goals", "iep", "tracking", "done"] | None = None,
    sort: Literal["name", "needs_action"] = "name",
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=25, ge=1, le=200),
    db: Session = Depends(get_db),
    user: User = Depends(require_learner_readers),
) -> LearnerList:
    page = learner_list_service.page(
        db,
        user,
        sort=sort,
        step=step,
        search=search,
        grade_level=grade_level,
        section=section,
        school_year=school_year,
        status=status_filter,
        adviser=adviser,
        offset=offset,
        limit=limit,
    )
    return LearnerList(
        items=[LearnerListItem(**LearnerRead.model_validate(learner).model_dump(), journey=journey, advisers=advisers)
               for learner, journey, advisers in page["rows"]],
        total=page["total"],
        needs_action=page["needs_action"],
        advisers=learner_list_service.adviser_options(db, user),
    )


@router.post("", response_model=LearnerRead, status_code=status.HTTP_201_CREATED)
def create_learner(
    payload: LearnerCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_learner_editors),
) -> Learner:
    learner = learner_service.create_learner(db, payload)
    audit.record(db, user=user, action="learner.create", category=AuditCategory.CHANGE,
                 summary="Created learner record", entity=("learner", learner.id),
                 learner_id=learner.id, details={"learner_code": learner.learner_code}, commit=True)
    return learner


@router.get("/{learner_id}", response_model=LearnerRead)
def get_learner(
    learner_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_learner_readers),
) -> Learner:
    return learner_service.get_visible_learner(db, learner_id, user)


@router.patch("/{learner_id}", response_model=LearnerRead)
def update_learner(
    learner_id: int,
    payload: LearnerUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_learner_editors),
) -> Learner:
    learner = learner_service.get_visible_learner(db, learner_id, user)
    changes = payload.model_dump(exclude_unset=True)
    fields = audit.changed_fields(learner, changes)
    old_status = learner.status
    learner = learner_service.update_learner(db, learner, payload)
    details: dict = {"fields": fields}
    if learner.status != old_status:
        details["status"] = {"from": old_status, "to": learner.status}
    audit.record(db, user=user, action="learner.update", category=AuditCategory.CHANGE,
                 summary="Updated learner record", entity=("learner", learner.id),
                 learner_id=learner.id, details=details, commit=True)
    return learner


@router.get("/{learner_id}/summary", response_model=LearnerSummary)
def get_learner_summary(
    learner_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_learner_readers),
) -> LearnerSummary:
    learner = learner_service.get_visible_learner(db, learner_id, user)
    # Opening the learner profile is a sensitive read (Stage 14). The page re-fetches
    # this summary after every change, so one row per user and learner per 5 minutes.
    if not audit.recently_recorded(db, user=user, action="learner.view", learner_id=learner.id,
                                   minutes=LEARNER_VIEW_DEDUPE_MINUTES):
        audit.record(db, user=user, action="learner.view", category=AuditCategory.ACCESS,
                     summary="Opened learner profile", entity=("learner", learner.id),
                     learner_id=learner.id, commit=True)
    return LearnerSummary(
        learner=LearnerRead.model_validate(learner),
        modules=learner_service.get_summary(db, learner),
    )


@router.get("/{learner_id}/assignments", response_model=list[AssignmentRead])
def list_assignments(
    learner_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_learner_readers),
) -> list[LearnerAssignment]:
    learner = learner_service.get_visible_learner(db, learner_id, user)
    return learner_service.list_assignments(db, learner)


@router.post(
    "/{learner_id}/assignments",
    response_model=AssignmentRead,
    status_code=status.HTTP_201_CREATED,
)
def add_assignment(
    learner_id: int,
    payload: AssignmentCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_learner_editors),
) -> LearnerAssignment:
    learner = learner_service.get_visible_learner(db, learner_id, user)
    assignment = learner_service.add_assignment(db, learner, payload)
    audit.record(db, user=user, action="learner.assign", category=AuditCategory.CHANGE,
                 summary="Assigned teacher to learner", entity=("learner", learner.id),
                 learner_id=learner.id, details={"teacher_id": assignment.user_id}, commit=True)
    return assignment


@router.delete("/{learner_id}/assignments/{assignment_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_assignment(
    learner_id: int,
    assignment_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_learner_editors),
) -> Response:
    learner = learner_service.get_visible_learner(db, learner_id, user)
    learner_service.remove_assignment(db, learner, assignment_id)
    audit.record(db, user=user, action="learner.unassign", category=AuditCategory.CHANGE,
                 summary="Removed teacher assignment", entity=("learner", learner.id),
                 learner_id=learner.id, details={"assignment_id": assignment_id}, commit=True)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
