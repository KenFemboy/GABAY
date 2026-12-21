from datetime import datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, Field

from app.schemas.common import strip_optional, strip_required

Title = Annotated[str, Field(min_length=1, max_length=150), AfterValidator(strip_required)]
Description = Annotated[str, Field(max_length=5000)]


class TemplateSkill(BaseModel):
    domain: Annotated[Annotated[str, Field(max_length=32)] | None, BeforeValidator(strip_optional)] = None
    skill: Annotated[Annotated[str, Field(max_length=120)] | None, BeforeValidator(strip_optional)] = None


Skills = Annotated[list[TemplateSkill], Field(max_length=20)]


class TemplateCreate(BaseModel):
    title: Title
    description: Description = ""
    skills: Skills = []


class TemplateUpdate(BaseModel):
    title: Title | None = None
    description: Description | None = None
    skills: Skills | None = None


class TemplateRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: str
    skills: list[TemplateSkill]
    created_at: datetime
    updated_at: datetime


class TemplateList(BaseModel):
    items: list[TemplateRead]
    limit: int
