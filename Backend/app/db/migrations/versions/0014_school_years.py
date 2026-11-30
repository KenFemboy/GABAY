"""Create school_years (set-up of school years and the current one).

Revision ID: 0014_school_years
Revises: 0013_audit_logs
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0014_school_years"
down_revision: Union[str, Sequence[str], None] = "0013_audit_logs"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "school_years",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(9), nullable=False, unique=True),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=False),
        sa.Column("is_current", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_by", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("end_date > start_date", name="ck_school_years_dates"),
    )
    if op.get_bind().dialect.name == "postgresql":
        # At most one current school year.
        op.execute("CREATE UNIQUE INDEX uq_school_years_current ON school_years (is_current) WHERE is_current")


def downgrade() -> None:
    op.drop_table("school_years")
