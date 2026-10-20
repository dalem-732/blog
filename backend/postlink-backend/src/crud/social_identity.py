# src/crud/social_identity.py
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.exc import IntegrityError
from typing import Optional
from uuid import UUID

from src.models.social_identity import SocialIdentity


class SocialIdentityCRUD:

    async def get_by_provider_and_provider_user_id(
        self, db: AsyncSession, *, provider: str, provider_user_id: str
    ) -> Optional[SocialIdentity]:
        """Найти identity по паре (provider, provider_user_id) — шаг 1 create-or-login."""
        result = await db.execute(
            select(SocialIdentity).where(
                SocialIdentity.provider == provider,
                SocialIdentity.provider_user_id == provider_user_id,
            )
        )
        return result.scalar_one_or_none()

    async def get_by_user_id(self, db: AsyncSession, user_id: UUID) -> list[SocialIdentity]:
        """Все привязанные провайдеры пользователя (для будущего UI, вне скоупа #41)."""
        result = await db.execute(
            select(SocialIdentity).where(SocialIdentity.user_id == user_id)
        )
        return list(result.scalars().all())

    async def create(
        self, db: AsyncSession, *, user_id: UUID, provider: str, provider_user_id: str
    ) -> SocialIdentity:
        """
        Создать привязку identity → user.

        Уникальность (provider, provider_user_id) гарантируется constraint'ом
        на уровне БД (uq_social_identity_provider_user) — если два конкурентных
        запроса попытаются привязать одну и ту же identity одновременно,
        второй упадёт с IntegrityError. В рамках #41 это перехватывается как
        account_conflict в вызывающем коде (social_auth_service.create_or_login
        уже проверяет get_by_provider_and_provider_user_id ДО create, поэтому
        конкурентная гонка — редкий edge case, а не основной путь).
        """
        identity = SocialIdentity(
            user_id=user_id,
            provider=provider,
            provider_user_id=provider_user_id,
        )
        db.add(identity)
        try:
            await db.commit()
        except IntegrityError:
            await db.rollback()
            raise
        await db.refresh(identity)
        return identity


social_identity_crud = SocialIdentityCRUD()
