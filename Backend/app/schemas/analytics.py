from datetime import date

from pydantic import BaseModel


class FilterOptions(BaseModel):
    school_years: list[str]
    grades: list[str]
    sections: list[str]
    current_school_year: str


class AppliedFilters(BaseModel):
    school_year: str
    grade: str | None
    section: str | None


class GradeCount(BaseModel):
    grade: str
    count: int


class CaseloadRead(BaseModel):
    active_learners: int
    learners_by_grade: list[GradeCount]
    iep_finalized: int
    iep_draft_only: int
    iep_none: int
    iep_coverage_pct: float | None
    reviews_due_30d: int


class DomainStatus(BaseModel):
    domain: str
    total: int
    statuses: dict[str, int]


class GoalProgressRead(BaseModel):
    goals_total: int
    goals_by_status: dict[str, int]
    goals_by_domain_status: list[DomainStatus]
    on_track_or_met_pct: float | None
    goals_below_aim: int


class Overview(BaseModel):
    filters: AppliedFilters
    caseload: CaseloadRead
    goals: GoalProgressRead


class ActivityRead(BaseModel):
    filters: AppliedFilters
    date_from: date
    date_to: date
    months: list[str]
    ilaw_per_month: list[int]
    progress_per_month: list[int]
    ilaw_total: int
    progress_total: int
    ilaw_linked: int
    ilaw_linked_pct: float | None


class DrillLearner(BaseModel):
    id: int
    full_name: str
    learner_code: str
    grade_level: str
    section: str


class DrillGoal(BaseModel):
    learner_id: int
    learner_name: str
    learner_code: str
    goal_id: int
    goal_number: int
    domain: str | None
    statement: str
    status: str
    latest: float | None
    target: float | None
    unit: str | None


class DrilldownRead(BaseModel):
    metric: str
    value: str | None
    kind: str
    total: int
    learners: list[DrillLearner]
    goals: list[DrillGoal]


class MetricDefinition(BaseModel):
    group: str
    label: str
    definition: str
    formula: str


class Definitions(BaseModel):
    base_population: str
    metrics: dict[str, MetricDefinition]
