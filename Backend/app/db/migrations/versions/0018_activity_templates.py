"""Activity templates for Log the week (per teacher).

Revision ID: 0018_activity_templates
Revises: 0017_goal_review
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0018_activity_templates"
down_revision: Union[str, Sequence[str], None] = "0017_goal_review"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "activity_templates",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("owner_id", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(length=150), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("skills", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("owner_id", "title", name="uq_activity_templates_owner_title"),
    )
    op.create_index("ix_activity_templates_owner_id", "activity_templates", ["owner_id"])


def downgrade() -> None:
    op.drop_index("ix_activity_templates_owner_id", table_name="activity_templates")
    op.drop_table("activity_templates")
