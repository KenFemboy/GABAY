from typing import Literal

from pydantic import BaseModel


class JourneyStep(BaseModel):
    key: Literal["report", "findings", "goals", "iep", "tracking"]
    state: Literal["not_started", "in_progress", "needs_check", "done"]
    detail: str
    count: int = 0


class Journey(BaseModel):
    steps: list[JourneyStep]
    current: str | None


class CardItem(BaseModel):
    label: str
    sublabel: str = ""
    to: str | None = None
    learner_id: int | None = None


class HomeCard(BaseModel):
    key: str
    tone: Literal["reading", "check", "alert", "done", "info"]
    count: int
    to: str | None = None
    items: list[CardItem] = []


class Home(BaseModel):
    role: str
    school_year: str
    cards: list[HomeCard]
