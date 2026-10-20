"""add social_identities table and make password_hash nullable

Revision ID: 20260712_social_auth
Revises: 20260704_notifications
Create Date: 2026-07-12

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "20260712_social_auth"
down_revision: Union[str, None] = "20260704_notifications"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ── users.password_hash → nullable ──────────────────────────────
    # Social-only пользователи (создались через Яндекс/VK) не имеют
    # пароля вообще, пока сами не зададут его через set-password.
    op.alter_column(
        "users",
        "password_hash",
        existing_type=sa.String(),
        nullable=True,
    )

    # ── social_identities ────────────────────────────────────────────
    op.create_table(
        "social_identities",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("provider", sa.String(length=20), nullable=False),
        sa.Column("provider_user_id", sa.String(length=255), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("provider", "provider_user_id", name="uq_social_identity_provider_user"),
    )
    op.create_index(
        "ix_social_identities_user_id",
        "social_identities",
        ["user_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_social_identities_user_id", table_name="social_identities")
    op.drop_table("social_identities")

    # Откат nullable → NOT NULL небезопасен, если к моменту отката уже
    # есть social-only пользователи без пароля — апгрейд отклонится
    # ограничением NOT NULL на существующих NULL-значениях. Это осознанное
    # решение: откат этой миграции для проекта с активными social-only
    # пользователями требует ручного вмешательства (либо удалить таких
    # пользователей, либо сгенерировать им временный пароль), а не
    # автоматического downgrade.
    op.alter_column(
        "users",
        "password_hash",
        existing_type=sa.String(),
        nullable=False,
    )
