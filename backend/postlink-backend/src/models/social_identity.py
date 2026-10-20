# src/models/social_identity.py
"""
Social identity — связь пользователя PostLink с аккаунтом во внешнем
OAuth-провайдере (Яндекс, VK). Один User может иметь несколько
SocialIdentity (по одной на каждый провайдер, который он подключил).

Issue: "social auth: Подготовка backend-каркаса (1/4)".
"""
from sqlalchemy import Column, String, DateTime, ForeignKey, UniqueConstraint, Index
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from src.core.database import Base
import uuid


class SocialIdentity(Base):
    __tablename__ = "social_identities"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )

    # "yandex" | "vk" — строка, не enum, чтобы добавлять провайдеров
    # без миграции типа. Список поддерживаемых значений валидируется
    # на уровне Pydantic-схемы (schemas/social_auth.py), не БД.
    provider = Column(String(20), nullable=False)

    # ID пользователя в системе провайдера (Яндекс: "id" из userinfo;
    # VK: "user_id" из access_token response). Строка — у разных
    # провайдеров разный тип (int/str), не унифицируем на уровне БД.
    provider_user_id = Column(String(255), nullable=False)

    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    user = relationship("User", back_populates="social_identities")

    __table_args__ = (
        # Один и тот же provider_user_id не может быть привязан дважды
        # к разным пользователям PostLink — это и есть проверка
        # "identity уже привязана к другому user" из критериев приёмки.
        UniqueConstraint("provider", "provider_user_id", name="uq_social_identity_provider_user"),
        # Быстрый поиск всех identity пользователя (для будущего UI
        # "подключённые аккаунты" — вне скоупа этого issue, но индекс
        # не помешает уже сейчас).
        Index("ix_social_identities_user_id", "user_id"),
    )
