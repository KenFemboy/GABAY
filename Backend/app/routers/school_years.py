"""School years, the rollover wizard and system health (Stage 16 Phase 3)."""

from datetime import date

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.permissions import get_current_user, require_admin, require_roles
from app.db.session import get_db
from app.models.audit import AuditCategory
from app.models.user import Role, User
from app.services import audit, health_service, school_year_service

router = APIRouter(prefix="/api", tags=["school-years"])

# Moving learners into the new school year: the Administrator (who sets up the years) or the
# SNED Coordinator (who owns the learner records).
require_rollover = require_roles(Role.SYSTEM_ADMIN, Role.SNED_COORDINATOR)


class SchoolYearRead(BaseModel):
    model_config = {"from_attributes": True}
    id: int
    name: str
    start_date: date
    end_date: date
    is_current: bool


class SchoolYearList(BaseModel):
    items: list[SchoolYearRead]
    current: str  # the year GABAY treats as current (set up, or guessed when none is)
    is_set_up: bool


class SchoolYearCreate(BaseModel):
    name: str = Field(min_length=9, max_length=9)
    start_date: date
    end_date: date


class SchoolYearUpdate(BaseModel):
    start_date: date | None = None
    end_date: date | None = None


class RolloverRowRead(BaseModel):
    learner_id: int
    learner_code: str
    full_name: str
    grade_level: str
    section: str
    proposed_grade: str | None
    teachers: list[str]


class RolloverPreview(BaseModel):
    from_year: str
    to_year: str
    learners: list[RolloverRowRead]


class RolloverItem(BaseModel):
    learner_id: int
    include: bool = True
    graduate: bool = False
    new_grade: str | None = None


class RolloverRequest(BaseModel):
    items: list[RolloverItem] = Field(max_length=5000)
    copy_assignments: bool = True


class RolloverResultRead(BaseModel):
    from_year: str
    to_year: str
    moved: int
    graduated: int
    skipped: int
    assignments_copied: int


def _audit_year(db: Session, user: User, year, action: str, summary: str, details: dict | None = None) -> None:
    audit.record(db, user=user, action=action, category=AuditCategory.ADMIN, summary=summary,
                 entity=("school_year", year.id), details={"name": year.name, **(details or {})}, commit=True)


@router.get("/school-years", response_model=SchoolYearList)
def list_school_years(db: Session = Depends(get_db), _: User = Depends(get_current_user)) -> SchoolYearList:
    items = school_year_service.list_years(db)
    return SchoolYearList(items=[SchoolYearRead.model_validate(y) for y in items],
                          current=school_year_service.current_name(db),
                          is_set_up=school_year_service.current(db) is not None)


@router.post("/school-years", response_model=SchoolYearRead, status_code=status.HTTP_201_CREATED)
def create_school_year(payload: SchoolYearCreate, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    year = school_year_service.create(db, user, payload.name, payload.start_date, payload.end_date)
    _audit_year(db, user, year, "school_year.create", "Set up a school year",
                {"start_date": year.start_date.isoformat(), "end_date": year.end_date.isoformat()})
    return year


@router.patch("/school-years/{year_id}", response_model=SchoolYearRead)
def update_school_year(year_id: int, payload: SchoolYearUpdate, db: Session = Depends(get_db),
                       user: User = Depends(require_admin)):
    year = school_year_service.update(db, school_year_service.get(db, year_id), payload.start_date, payload.end_date)
    _audit_year(db, user, year, "school_year.update", "Changed school year dates",
                {"start_date": year.start_date.isoformat(), "end_date": year.end_date.isoformat()})
    return year


@router.post("/school-years/{year_id}/make-current", response_model=SchoolYearRead)
def make_current(year_id: int, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    year = school_year_service.make_current(db, school_year_service.get(db, year_id))
    _audit_year(db, user, year, "school_year.make_current", "Set the current school year")
    return year


@router.get("/school-years/{year_id}/rollover", response_model=RolloverPreview)
def rollover_preview(year_id: int, db: Session = Depends(get_db), _: User = Depends(require_rollover)):
    target = school_year_service.get(db, year_id)
    source, rows = school_year_service.preview(db, target)
    return RolloverPreview(from_year=source, to_year=target.name, learners=[RolloverRowRead(**r.__dict__) for r in rows])


@router.post("/school-years/{year_id}/rollover", response_model=RolloverResultRead)
def run_rollover(year_id: int, payload: RolloverRequest, db: Session = Depends(get_db),
                 user: User = Depends(require_rollover)):
    target = school_year_service.get(db, year_id)
    result = school_year_service.rollover(db, target, [i.model_dump() for i in payload.items], payload.copy_assignments)
    for learner, old, new in result.moved:
        audit.record(db, user=user, action="learner.rollover", category=AuditCategory.CHANGE,
                     summary="Moved to the new school year", entity=("learner", learner.id), learner_id=learner.id,
                     details={"school_year": {"from": result.source, "to": result.target},
                              "grade_level": {"from": old, "to": new}})
    for learner in result.graduated:
        audit.record(db, user=user, action="learner.rollover", category=AuditCategory.CHANGE,
                     summary="Marked as graduated at the end of the school year", entity=("learner", learner.id),
                     learner_id=learner.id, details={"status": {"from": "active", "to": "graduated"},
                                                     "school_year": result.source})
    audit.record(db, user=user, action="school_year.rollover", category=AuditCategory.CHANGE,
                 summary="Started the new school year", entity=("school_year", target.id),
                 details={"from": result.source, "to": result.target, "moved": len(result.moved),
                          "graduated": len(result.graduated), "skipped": result.skipped,
                          "assignments_copied": result.assignments_copied}, commit=True)
    return RolloverResultRead(from_year=result.source, to_year=result.target, moved=len(result.moved),
                              graduated=len(result.graduated), skipped=result.skipped,
                              assignments_copied=result.assignments_copied)


@router.get("/admin/health")
def system_health(db: Session = Depends(get_db), _: User = Depends(require_admin)) -> dict:
    """Plain-language system checks for the Administrator."""
    return health_service.health(db)
