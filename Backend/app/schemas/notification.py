from datetime import datetime

from pydantic import BaseModel, Field, model_validator


class NotificationRead(BaseModel):
    id: int
    kind: str
    learner_id: int | None = None
    learner_name: str | None = None  # "Andrea M."
    link: str | None = None
    details: dict = {}
    created_at: datetime
    read_at: datetime | None = None


class NotificationPage(BaseModel):
    items: list[NotificationRead]
    total: int
    unread: int


class MarkRead(BaseModel):
    """Either some notifications by id, or all of them."""

    ids: list[int] | None = Field(default=None, max_length=200)
    all: bool = False

    @model_validator(mode="after")
    def one_of(self) -> "MarkRead":
        if (self.ids is None) == (not self.all):
            raise ValueError("Send either ids or all: true.")
        return self


class Unread(BaseModel):
    unread: int
