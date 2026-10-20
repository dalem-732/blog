# src/crud/push_subscription.py
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional, List
from uuid import UUID

from src.models.push_subscription import PushSubscription
from src.schemas.push_subscription import PushSubscriptionCreate, PushSubscriptionUpdate


class PushSubscriptionCRUD:
    async def create(
        self,
        db: AsyncSession,
        subscription_data: PushSubscriptionCreate
    ) -> PushSubscription:
        """Создать новую подписку"""
        subscription = PushSubscription(
            user_id=subscription_data.user_id,
            endpoint=subscription_data.endpoint,
            keys=subscription_data.keys.dict(),
            user_agent=subscription_data.user_agent
        )
        db.add(subscription)
        await db.commit()
        await db.refresh(subscription)
        return subscription

    async def get_by_user(self, db: AsyncSession, user_id: UUID) -> List[PushSubscription]:
        """Получить все подписки пользователя"""
        result = await db.execute(
            select(PushSubscription).where(
                PushSubscription.user_id == user_id,
                PushSubscription.is_active == True
            )
        )
        return result.scalars().all()

    async def get_by_endpoint(self, db: AsyncSession, endpoint: str) -> Optional[PushSubscription]:
        """Получить подписку по endpoint"""
        result = await db.execute(
            select(PushSubscription).where(PushSubscription.endpoint == endpoint)
        )
        return result.scalar_one_or_none()

    async def delete(self, db: AsyncSession, endpoint: str) -> bool:
        """Удалить подписку"""
        result = await db.execute(
            update(PushSubscription)
            .where(PushSubscription.endpoint == endpoint)
            .values(is_active=False)
        )
        await db.commit()
        return result.rowcount > 0

    async def delete_by_user(self, db: AsyncSession, user_id: UUID) -> bool:
        """Удалить все подписки пользователя"""
        result = await db.execute(
            update(PushSubscription)
            .where(PushSubscription.user_id == user_id)
            .values(is_active=False)
        )
        await db.commit()
        return result.rowcount > 0


push_subscription_crud = PushSubscriptionCRUD()