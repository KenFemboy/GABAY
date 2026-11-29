from datetime import datetime

from pydantic import BaseModel


class AuditRead(BaseModel):
    """A full audit row, for the audit viewer (System Admin / SNED Coordinator)."""

    id: int
    occurred_at: datetime
    actor_user_id: int | None
    actor_name: str
    actor_role: str | None
    category: str
    action: str
    entity_type: str | None
    entity_id: int | None
    learner_id: int | None
    learner_code: str | None = None
    learner_name: str | None = None
    summary: str
    details: dict
    ip_address: str | None
    user_agent: str | None
    request_id: str | None

    model_config = {"from_attributes": True}


class AuditList(BaseModel):
    items: list[AuditRead]
    total: int


class HistoryItem(BaseModel):
    """A record-history row. No IP address or user agent: anyone who can see the record sees this."""

    id: int
    occurred_at: datetime
    actor_name: str
    actor_role: str | None
    category: str
    action: str
    entity_type: str | None
    entity_id: int | None
    summary: str
    details: dict

    model_config = {"from_attributes": True}


class HistoryList(BaseModel):
    items: list[HistoryItem]
    total: int


class ActorOption(BaseModel):
    id: int
    name: str


class AuditOptions(BaseModel):
    categories: list[str]
    actions: list[str]
    entity_types: list[str]
    actors: list[ActorOption]
