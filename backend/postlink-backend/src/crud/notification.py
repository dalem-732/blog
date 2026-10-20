from sqlalchemy import select, func, update
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional, List, Tuple
from uuid import UUID

from src.models.notification import Notification


class NotificationCRUD:
    """
    CRUD для inbox-уведомлений.
    Все выборки и обновления строго фильтруются по user_id — чужие
    уведомления никогда не попадают в ответ (требование безопасности issue #109).
    """

    async def create(
        self,
        db: AsyncSession,
        *,
        user_id: UUID,
        title: str,
        body: Optional[str],
        url: str,
        event_type: Optional[str] = None,
    ) -> Notification:
        """Создать inbox-запись. Вызывается параллельно с отправкой push."""
        notification = Notification(
            user_id=user_id,
            title=title,
            body=body,
            url=url,
            event_type=event_type,
        )
        db.add(notification)
        await db.commit()
        await db.refresh(notification)
        return notification

    async def get_inbox(
        self,
        db: AsyncSession,
        user_id: UUID,
        *,
        limit: int = 20,
        offset: int = 0,
    ) -> Tuple[List[Notification], int, int]:
        """
        Вернуть (items, unread_count, total) для GET /notifications/inbox.
        Сортировка created_at DESC.
        """
        base_filter = Notification.user_id == user_id

        total_result = await db.execute(
            select(func.count(Notification.id)).where(base_filter)
        )
        total = total_result.scalar() or 0

        unread_result = await db.execute(
            select(func.count(Notification.id)).where(
                base_filter, Notification.is_read == False
            )
        )
        unread_count = unread_result.scalar() or 0

        items_result = await db.execute(
            select(Notification)
            .where(base_filter)
            .order_by(Notification.created_at.desc())
            .offset(offset)
            .limit(limit)
        )
        items = list(items_result.scalars().all())

        return items, unread_count, total

    async def get_unread_count(self, db: AsyncSession, user_id: UUID) -> int:
        """Только счётчик непрочитанных — используется в ответах mark-all/mark-one."""
        result = await db.execute(
            select(func.count(Notification.id)).where(
                Notification.user_id == user_id, Notification.is_read == False
            )
        )
        return result.scalar() or 0

    async def get_by_id_for_user(
        self, db: AsyncSession, notification_id: UUID, user_id: UUID
    ) -> Optional[Notification]:
        """
        Получить одно уведомление строго в рамках владельца.
        Возвращает None если уведомление чужое или не существует —
        роут превращает это в 404, не раскрывая факт существования чужой записи.
        """
        result = await db.execute(
            select(Notification).where(
                Notification.id == notification_id,
                Notification.user_id == user_id,
            )
        )
        return result.scalar_one_or_none()

    async def mark_read(self, db: AsyncSession, notification: Notification) -> Notification:
        """Пометить одно уведомление прочитанным."""
        notification.is_read = True
        await db.commit()
        await db.refresh(notification)
        return notification

    async def mark_all_read(self, db: AsyncSession, user_id: UUID) -> int:
        """
        Пометить все непрочитанные уведомления пользователя.
        Возвращает количество обновлённых строк.
        """
        result = await db.execute(
            update(Notification)
            .where(Notification.user_id == user_id, Notification.is_read == False)
            .values(is_read=True)
        )
        await db.commit()
        return result.rowcount or 0


notification_crud = NotificationCRUD()
