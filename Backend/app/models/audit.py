"""Append-only audit log (Stage 14).

One row per security-relevant event: sign-ins, account changes, sensitive reads,
record changes, approvals and AI decisions. Rows never hold passwords, tokens,
keys or document/record text (see app.services.audit.sanitize).

Rows cannot be edited or deleted:
- database triggers reject UPDATE, DELETE (and TRUNCATE on PostgreSQL);
- ORM mapper events raise before an update or delete is flushed;
- the API has no update or delete route.
"""

from datetime import datetime
from enum import StrEnum

from sqlalchemy import (
    JSON,
    BigInteger,
    CheckConstraint,
    DateTime,
    DDL,
    ForeignKey,
    Index,
    Integer,
    String,
    event,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, in_list

APPEND_ONLY_MESSAGE = "audit_logs is append-only"


class AuditCategory(StrEnum):
    AUTH = "auth"  # sign-in, sign-out, password changes
    ADMIN = "admin"  # user accounts
    ACCESS = "access"  # sensitive reads
    CHANGE = "change"  # record create / update / delete
    APPROVAL = "approval"  # approvals and finalizations
    AI = "ai"  # AI / model-assisted decisions


class AuditLog(Base):
    __tablename__ = "audit_logs"
    __table_args__ = (
        CheckConstraint(in_list("category", AuditCategory), name="ck_audit_logs_category"),
        Index("ix_audit_logs_entity", "entity_type", "entity_id"),
    )

    # BigInteger on PostgreSQL; plain INTEGER on SQLite so autoincrement works in tests.
    id: Mapped[int] = mapped_column(
        BigInteger().with_variant(Integer, "sqlite"), primary_key=True, autoincrement=True
    )
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )
    # Users are deactivated, never deleted, so the FK has no ON DELETE action.
    actor_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), index=True)
    actor_name: Mapped[str] = mapped_column(String(160), nullable=False)
    actor_role: Mapped[str | None] = mapped_column(String(32))

    category: Mapped[str] = mapped_column(String(16), nullable=False)
    action: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    entity_type: Mapped[str | None] = mapped_column(String(32))
    entity_id: Mapped[int | None] = mapped_column(Integer)
    learner_id: Mapped[int | None] = mapped_column(Integer, index=True)
    summary: Mapped[str] = mapped_column(String(300), nullable=False)
    details: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)

    ip_address: Mapped[str | None] = mapped_column(String(45))
    user_agent: Mapped[str | None] = mapped_column(String(200))
    request_id: Mapped[str | None] = mapped_column(String(36))


class AuditImmutableError(RuntimeError):
    pass


@event.listens_for(AuditLog, "before_update")
def _block_update(mapper, connection, target) -> None:  # noqa: ANN001
    raise AuditImmutableError(APPEND_ONLY_MESSAGE)


@event.listens_for(AuditLog, "before_delete")
def _block_delete(mapper, connection, target) -> None:  # noqa: ANN001
    raise AuditImmutableError(APPEND_ONLY_MESSAGE)


# Database triggers. The same SQL is used by migration 0013 for PostgreSQL;
# these listeners add them whenever the table is created with metadata.create_all
# (the SQLite test database).
PG_TRIGGER_SQL = [
    f"""
    CREATE OR REPLACE FUNCTION audit_logs_block_change() RETURNS trigger AS $$
    BEGIN
        RAISE EXCEPTION '{APPEND_ONLY_MESSAGE}';
    END;
    $$ LANGUAGE plpgsql
    """,
    """
    CREATE TRIGGER audit_logs_no_update_delete
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION audit_logs_block_change()
    """,
    """
    CREATE TRIGGER audit_logs_no_truncate
    BEFORE TRUNCATE ON audit_logs
    FOR EACH STATEMENT EXECUTE FUNCTION audit_logs_block_change()
    """,
]
SQLITE_TRIGGER_SQL = [
    f"""
    CREATE TRIGGER audit_logs_no_update BEFORE UPDATE ON audit_logs
    BEGIN SELECT RAISE(ABORT, '{APPEND_ONLY_MESSAGE}'); END
    """,
    f"""
    CREATE TRIGGER audit_logs_no_delete BEFORE DELETE ON audit_logs
    BEGIN SELECT RAISE(ABORT, '{APPEND_ONLY_MESSAGE}'); END
    """,
]

for _sql in PG_TRIGGER_SQL:
    event.listen(AuditLog.__table__, "after_create", DDL(_sql).execute_if(dialect="postgresql"))
for _sql in SQLITE_TRIGGER_SQL:
    event.listen(AuditLog.__table__, "after_create", DDL(_sql).execute_if(dialect="sqlite"))
