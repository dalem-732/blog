"""merge heads: social_auth and login_history

Revision ID: 20260722_merge_heads
Revises: 20260712_social_auth, 20260714_login_history
Create Date: 2026-07-22

Ветки social-auth (20260712_social_auth) и login-history
(20260714_login_history) были смёржены в develop параллельно от одного
родителя (20260704_notifications), из-за чего alembic видел два head'а
одновременно. Схемы не пересекаются (social_identities vs login_history),
поэтому это чисто объединяющая ревизия без каких-либо DDL-операций.
"""
from typing import Sequence, Union

revision: str = "20260722_merge_heads"
down_revision: Union[str, Sequence[str], None] = (
    "20260712_social_auth",
    "20260714_login_history",
)
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
