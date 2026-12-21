from pydantic import BaseModel


class AppSettingsRead(BaseModel):
    # A second Coordinator must activate a goal; the writer can't.
    goal_review_second_person: bool


class AppSettingsUpdate(BaseModel):
    goal_review_second_person: bool | None = None
