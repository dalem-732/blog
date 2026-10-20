from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.models.login_history import LoginHistory


class LoginHistoryCRUD:
    async def has_known_device(
            self,
            db: AsyncSession,
            user_id: UUID,
            user_agent: str,
    ) -> bool:
        result = await db.execute(
            select(LoginHistory.id).where(
                LoginHistory.user_id == user_id,
                LoginHistory.user_agent == user_agent,
            ).limit(1)
        )
        return result.scalar_one_or_none() is not None

    async def record_login(
            self,
            db: AsyncSession,
            user_id: UUID,
            ip: str,
            user_agent: str,
    ) -> LoginHistory:
        entry = LoginHistory(
            user_id=user_id,
            ip=ip,
            user_agent=user_agent,
        )
        db.add(entry)
        await db.commit()
        await db.refresh(entry)
        return entry


login_history_crud = LoginHistoryCRUD()
