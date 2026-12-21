"""Second-person review of goals: goals.reviewed_by / reviewed_at, and the app_settings table.

Revision ID: 0017_goal_review
Revises: 0016_must_change_password
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0017_goal_review"
down_revision: Union[str, Sequence[str], None] = "0016_must_change_password"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("goals", sa.Column("reviewed_by", sa.Integer(), nullable=True))
    op.add_column("goals", sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True))
    op.create_foreign_key("fk_goals_reviewed_by", "goals", "users", ["reviewed_by"], ["id"])
    op.create_table(
        "app_settings",
        sa.Column("key", sa.String(length=64), nullable=False),
        sa.Column("value", sa.JSON(), nullable=False),
        sa.Column("updated_by", sa.Integer(), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["updated_by"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("key"),
    )


def downgrade() -> None:
    op.drop_table("app_settings")
    op.drop_constraint("fk_goals_reviewed_by", "goals", type_="foreignkey")
    op.drop_column("goals", "reviewed_at")
    op.drop_column("goals", "reviewed_by")
