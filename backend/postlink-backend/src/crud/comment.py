# src/crud/comment.py
from sqlalchemy import select, delete
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional, List
from uuid import UUID

from src.models.comment import Comment
from src.schemas.comment import CommentCreate, CommentUpdate


class CommentCRUD:
    """
    CRUD для таблицы comments.

    Comment — это только ссылка-указатель из PostgreSQL на сообщение в Redis.
    Хранит: post_id, user_id, redis_message_id (UUID сообщения в Redis-списке).
    Само содержимое сообщений живёт в ChatHandler (Redis).

    [FIX] Убран весь Redis-код (self.redis, redis.set/delete).
    comment.__dict__ содержал _sa_instance_state и не десериализовывался.
    Ключи comment:{id} нигде в проекте не читались — мёртвый код.
    """

    async def get_by_id(self, db: AsyncSession, comment_id: int) -> Optional[Comment]:
        """Получить комментарий по ID"""
        result = await db.execute(
            select(Comment).where(Comment.id == comment_id)
        )
        return result.scalar_one_or_none()

    async def get_all_by_post(self, db: AsyncSession, post_id: UUID) -> List[Comment]:
        """Получить все комментарии к посту (ссылки на Redis-сообщения)"""
        result = await db.execute(
            select(Comment)
            .where(Comment.post_id == post_id)
            .order_by(Comment.created_at)
        )
        return list(result.scalars().all())

    async def get_by_redis_message_id(
        self, db: AsyncSession, redis_message_id: str
    ) -> Optional[Comment]:
        """
        Найти запись по ID Redis-сообщения.
        Используется при удалении сообщения из чата — чтобы не делать
        get_all_by_post + цикл в websocket_routes._handle_delete.
        """
        result = await db.execute(
            select(Comment).where(Comment.redis_message_id == redis_message_id)
        )
        return result.scalar_one_or_none()

    async def create(self, db: AsyncSession, comment_data: CommentCreate) -> Comment:
        """Создать запись-ссылку на Redis-сообщение"""
        new_comment = Comment(
            post_id=comment_data.post_id,
            user_id=comment_data.user_id,
            redis_message_id=comment_data.redis_message_id,
        )
        db.add(new_comment)
        await db.commit()
        await db.refresh(new_comment)
        return new_comment

    async def update(
        self, db: AsyncSession, comment_id: int, comment_data: CommentUpdate
    ) -> Optional[Comment]:
        """Обновить redis_message_id (редкий кейс)"""
        result = await db.execute(
            select(Comment).where(Comment.id == comment_id)
        )
        comment = result.scalar_one_or_none()
        if comment and comment_data.redis_message_id is not None:
            comment.redis_message_id = comment_data.redis_message_id
            await db.commit()
            await db.refresh(comment)
        return comment

    async def delete(self, db: AsyncSession, comment_id: int) -> Optional[Comment]:
        """Удалить одну запись-ссылку"""
        result = await db.execute(
            select(Comment).where(Comment.id == comment_id)
        )
        comment = result.scalar_one_or_none()
        if comment:
            await db.delete(comment)
            await db.commit()
        return comment

    async def get_all_by_user_id(self, db: AsyncSession, user_id: UUID) -> List[Comment]:
        """Все комментарии пользователя (для очистки Redis при удалении аккаунта)."""
        result = await db.execute(
            select(Comment)
            .where(Comment.user_id == user_id)
            .order_by(Comment.created_at)
        )
        return list(result.scalars().all())

    async def delete_by_post(self, db: AsyncSession, post_id: UUID) -> None:
        """
        Удалить все ссылки поста одним DELETE.
        Вызывается при удалении поста (posts.py).
        Содержимое Redis чистит ChatHandler.clear_chat() отдельно.
        """
        await db.execute(
            delete(Comment).where(Comment.post_id == post_id)
        )
        await db.commit()


comment_crud = CommentCRUD()
