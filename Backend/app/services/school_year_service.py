"""School-year set-up and the "start the new school year" rollover (Stage 16 Phase 3)."""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import APIError, conflict, not_found
from app.models.learner import GradeLevel, Learner, LearnerAssignment, LearnerStatus
from app.models.school_year import SchoolYear
from app.models.user import User

NAME = re.compile(r"^(\d{4})-(\d{4})$")
GRADE_ORDER = ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]


def _invalid(field: str, message: str) -> APIError:
    return APIError(422, "validation_error", "The request data is invalid.", details=[{"field": field, "message": message}])


def guess_name(today: date | None = None) -> str:
    """June-May school year containing ``today`` (used only when none is set up)."""
    today = today or date.today()
    first = today.year if today.month >= 6 else today.year - 1
    return f"{first}-{first + 1}"


def list_years(db: Session) -> list[SchoolYear]:
    return list(db.scalars(select(SchoolYear).order_by(SchoolYear.start_date.desc())))


def current(db: Session) -> SchoolYear | None:
    return db.scalar(select(SchoolYear).where(SchoolYear.is_current.is_(True)))


def current_name(db: Session, today: date | None = None) -> str:
    """The school year GABAY treats as current: the one set up by the Admin, else a guess."""
    year = current(db)
    return year.name if year else guess_name(today)


def get(db: Session, year_id: int) -> SchoolYear:
    year = db.get(SchoolYear, year_id)
    if year is None:
        raise not_found("School year not found.")
    return year


def _validate(name: str, start: date, end: date) -> None:
    match = NAME.match(name)
    if not match or int(match.group(2)) != int(match.group(1)) + 1:
        raise _invalid("name", "Use the form 2026-2027.")
    if end <= start:
        raise _invalid("end_date", "The end date must be after the start date.")
    if start.year != int(match.group(1)) or end.year != int(match.group(2)):
        raise _invalid("start_date", f"The dates must fall in {match.group(1)} and {match.group(2)}.")


def create(db: Session, user: User, name: str, start: date, end: date) -> SchoolYear:
    name = name.strip()
    _validate(name, start, end)
    if db.scalar(select(SchoolYear.id).where(SchoolYear.name == name)):
        raise conflict("school_year_exists", f"School year {name} already exists.")
    year = SchoolYear(name=name, start_date=start, end_date=end, is_current=False, created_by=user.id)
    db.add(year)
    db.commit()
    db.refresh(year)
    return year


def update(db: Session, year: SchoolYear, start: date | None, end: date | None) -> SchoolYear:
    start, end = start or year.start_date, end or year.end_date
    _validate(year.name, start, end)
    year.start_date, year.end_date = start, end
    db.commit()
    db.refresh(year)
    return year


def make_current(db: Session, year: SchoolYear) -> SchoolYear:
    for other in db.scalars(select(SchoolYear).where(SchoolYear.is_current.is_(True), SchoolYear.id != year.id)):
        other.is_current = False
    db.flush()
    year.is_current = True
    db.commit()
    db.refresh(year)
    return year


# --- Rollover ---------------------------------------------------------------------------------------


def next_grade(grade: str) -> str | None:
    """K -> 1, 1 -> 2, ..., 11 -> 12; 12 -> None (graduates); non-graded stays non-graded."""
    if grade == GradeLevel.NON_GRADED.value:
        return grade
    i = GRADE_ORDER.index(grade) if grade in GRADE_ORDER else -1
    return GRADE_ORDER[i + 1] if 0 <= i < len(GRADE_ORDER) - 1 else None


@dataclass
class RolloverRow:
    learner_id: int
    learner_code: str
    full_name: str
    grade_level: str
    section: str
    proposed_grade: str | None  # None = graduates
    teachers: list[str]


def _from_year(db: Session, target: SchoolYear) -> str:
    source = current_name(db)
    if source == target.name:
        raise conflict("same_school_year", "Choose a school year other than the current one to move learners into.")
    return source


def preview(db: Session, target: SchoolYear) -> tuple[str, list[RolloverRow]]:
    source = _from_year(db, target)
    learners = db.scalars(select(Learner).where(
        Learner.school_year == source, Learner.status == LearnerStatus.ACTIVE.value,
    ).order_by(Learner.grade_level, Learner.last_name, Learner.first_name))
    rows = []
    for learner in learners:
        teachers = [a.user_name for a in learner_assignments(db, learner.id, source)]
        rows.append(RolloverRow(learner.id, learner.learner_code, learner.full_name, learner.grade_level,
                                learner.section, next_grade(learner.grade_level), teachers))
    return source, rows


def learner_assignments(db: Session, learner_id: int, school_year: str) -> list[LearnerAssignment]:
    return list(db.scalars(select(LearnerAssignment).where(
        LearnerAssignment.learner_id == learner_id, LearnerAssignment.school_year == school_year)))


@dataclass
class RolloverResult:
    source: str
    target: str
    moved: list[tuple[Learner, str, str]]  # learner, old grade, new grade
    graduated: list[Learner]
    skipped: int
    assignments_copied: int


def rollover(db: Session, target: SchoolYear, items: list[dict], copy_assignments: bool) -> RolloverResult:
    """Move the chosen learners into ``target`` in one transaction, then make it current."""
    source = _from_year(db, target)
    result = RolloverResult(source, target.name, [], [], 0, 0)
    valid_grades = {g.value for g in GradeLevel}
    for item in items:
        learner = db.get(Learner, item["learner_id"])
        if learner is None or learner.school_year != source or learner.status != LearnerStatus.ACTIVE.value:
            raise conflict("learner_not_in_school_year",
                           f"Learner {item['learner_id']} is not an active learner of {source}.")
        if not item.get("include", True):
            result.skipped += 1
            continue
        if item.get("graduate"):
            learner.status = LearnerStatus.GRADUATED.value
            result.graduated.append(learner)
            continue
        new_grade = item.get("new_grade") or next_grade(learner.grade_level)
        if new_grade not in valid_grades:
            raise _invalid("new_grade", f"Choose a grade for {learner.learner_code}.")
        old_grade = learner.grade_level
        learner.grade_level = new_grade
        learner.school_year = target.name
        result.moved.append((learner, old_grade, new_grade))
        if copy_assignments:
            existing = {a.user_id for a in learner_assignments(db, learner.id, target.name)}
            for a in learner_assignments(db, learner.id, source):
                if a.user_id not in existing:
                    db.add(LearnerAssignment(learner_id=learner.id, user_id=a.user_id, school_year=target.name))
                    result.assignments_copied += 1
    for other in db.scalars(select(SchoolYear).where(SchoolYear.is_current.is_(True), SchoolYear.id != target.id)):
        other.is_current = False
    db.flush()
    target.is_current = True
    db.commit()
    return result
