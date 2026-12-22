from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel

from app.schemas.learner import NextAction


class JourneyStep(BaseModel):
    key: Literal["report", "findings", "goals", "iep", "tracking"]
    state: Literal["not_started", "in_progress", "needs_check", "done"]
    detail: str
    count: int = 0


class Journey(BaseModel):
    steps: list[JourneyStep]
    current: str | None
    # What the signed-in user does next for this learner; None when the next step is someone else's.
    next_action: NextAction | None = None


class CardItem(BaseModel):
    label: str
    sublabel: str = ""
    to: str | None = None
    learner_id: int | None = None
    # Only on the School Head's recent_ieps / recent_evaluations items.
    finalized_at: datetime | None = None
    finalized_by_name: str | None = None
    goal_count: int | None = None


class HomeCard(BaseModel):
    key: str
    tone: Literal["reading", "check", "alert", "done", "info"]
    count: int
    to: str | None = None
    items: list[CardItem] = []


class StepCount(BaseModel):
    key: Literal["report", "findings", "goals", "iep", "tracking"]
    count: int


class LearnerSteps(BaseModel):
    total: int
    steps: list[StepCount]


class ComingUpItem(BaseModel):
    date: date
    kind: Literal["annual_review", "goal_review", "year_end"]
    label: str
    learner_id: int | None = None
    to: str | None = None
    count: int = 1  # goal_review: how many goals are checked that day


class Home(BaseModel):
    role: str
    school_year: str
    cards: list[HomeCard]
    # Coordinator only; None for the other roles.
    steps: LearnerSteps | None = None
    coming_up: list[ComingUpItem] | None = None
