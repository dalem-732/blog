import pytest
import logging
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import uuid4
from datetime import datetime

from src.models.user import User
from src.models.post import Post
from src.models.comment import Comment
from src.schemas.comment import CommentCreate, CommentUpdate
from src.crud.comment import comment_crud

logger = logging.getLogger('crud_tests')


@pytest.mark.asyncio
class TestCommentCRUD:
    """Тесты для CRUD операций комментариев"""

    async def test_create_comment(self, db_session: AsyncSession, test_post: Post, test_user: User, redis_client):
        """Тест создания комментария"""
        logger.info("▶️ Запуск теста: test_create_comment")

        redis_id = f"msg_{uuid4()}"
        logger.debug(f"Создание комментария с redis_id: {redis_id}")

        comment_data = CommentCreate(
            post_id=test_post.id,
            user_id=test_user.id,
            redis_message_id=redis_id
        )

        comment = await comment_crud.create(db_session, comment_data)

        assert comment.id is not None
        assert isinstance(comment.id, int)
        assert comment.post_id == test_post.id
        assert comment.user_id == test_user.id
        assert comment.redis_message_id == redis_id
        assert isinstance(comment.created_at, datetime)

        logger.info(f"✅ Тест test_create_comment пройден, comment_id: {comment.id}")

    async def test_get_by_id(self, db_session: AsyncSession, test_comment: Comment, redis_client):
        """Тест получения комментария по ID"""
        logger.info("▶️ Запуск теста: test_get_by_id")
        comment_crud.redis = redis_client

        logger.debug(f"Поиск комментария по ID: {test_comment.id}")
        comment = await comment_crud.get_by_id(db_session, test_comment.id)

        assert comment is not None
        assert comment.id == test_comment.id
        assert comment.redis_message_id == test_comment.redis_message_id

        logger.info("✅ Тест test_get_by_id пройден")

    async def test_get_by_id_not_found(self, db_session: AsyncSession, redis_client):
        """Тест получения несуществующего комментария"""
        logger.info("▶️ Запуск теста: test_get_by_id_not_found")
        comment_crud.redis = redis_client

        comment_id = 999999
        logger.debug(f"Поиск несуществующего комментария: {comment_id}")

        comment = await comment_crud.get_by_id(db_session, comment_id)
        assert comment is None

        logger.info("✅ Тест test_get_by_id_not_found пройден")

    async def test_get_all_by_post(self, db_session: AsyncSession, test_post: Post, test_user: User, redis_client):
        """Тест получения всех комментариев поста"""
        logger.info("▶️ Запуск теста: test_get_all_by_post")
        comment_crud.redis = redis_client

        # Создаем несколько комментариев
        for i in range(3):
            comment = Comment(
                post_id=test_post.id,
                user_id=test_user.id,
                redis_message_id=f"msg_{i}_{uuid4()}"
            )
            db_session.add(comment)
        await db_session.commit()

        logger.debug(f"Получение комментариев для поста {test_post.id}")
        comments = await comment_crud.get_all_by_post(db_session, test_post.id)

        assert len(comments) >= 3
        assert all(c.post_id == test_post.id for c in comments)

        logger.info(f"✅ Тест test_get_all_by_post пройден, найдено комментариев: {len(comments)}")

    async def test_update_comment(self, db_session: AsyncSession, test_comment: Comment, redis_client):
        """Тест обновления комментария"""
        logger.info("▶️ Запуск теста: test_update_comment")

        new_redis_id = f"updated_msg_{uuid4()}"
        logger.debug(f"Обновление комментария {test_comment.id}, новый redis_id: {new_redis_id}")

        update_data = CommentUpdate(redis_message_id=new_redis_id)
        updated_comment = await comment_crud.update(db_session, test_comment.id, update_data)

        assert updated_comment is not None
        assert updated_comment.id == test_comment.id
        assert updated_comment.redis_message_id == new_redis_id

        logger.info("✅ Тест test_update_comment пройден")

    async def test_update_comment_not_found(self, db_session: AsyncSession, redis_client):
        """Тест обновления несуществующего комментария"""
        logger.info("▶️ Запуск теста: test_update_comment_not_found")
        comment_crud.redis = redis_client

        comment_id = 999999
        logger.debug(f"Обновление несуществующего комментария {comment_id}")

        update_data = CommentUpdate(redis_message_id="new_msg")
        updated_comment = await comment_crud.update(db_session, comment_id, update_data)

        assert updated_comment is None
        logger.info("✅ Тест test_update_comment_not_found пройден")

    async def test_delete_comment(self, db_session: AsyncSession, test_comment: Comment, redis_client):
        """Тест удаления комментария"""
        logger.info("▶️ Запуск теста: test_delete_comment")

        comment_id = test_comment.id
        logger.debug(f"Удаление комментария {comment_id}")

        deleted_comment = await comment_crud.delete(db_session, comment_id)

        assert deleted_comment is not None
        assert deleted_comment.id == comment_id

        # Проверяем что удален из БД
        comment = await comment_crud.get_by_id(db_session, comment_id)
        assert comment is None

        logger.info("✅ Тест test_delete_comment пройден")

    async def test_delete_comment_not_found(self, db_session: AsyncSession, redis_client):
        """Тест удаления несуществующего комментария"""
        logger.info("▶️ Запуск теста: test_delete_comment_not_found")
        comment_crud.redis = redis_client

        comment_id = 999999
        logger.debug(f"Удаление несуществующего комментария {comment_id}")

        deleted_comment = await comment_crud.delete(db_session, comment_id)
        assert deleted_comment is None

        logger.info("✅ Тест test_delete_comment_not_found пройден")

    async def test_delete_by_post(self, db_session: AsyncSession, test_post: Post, test_user: User, redis_client):
        """Тест удаления всех комментариев поста"""
        logger.info("▶️ Запуск теста: test_delete_by_post")

        # Создаем несколько комментариев
        comment_ids = []
        for i in range(3):
            comment = Comment(
                post_id=test_post.id,
                user_id=test_user.id,
                redis_message_id=f"msg_{i}_{uuid4()}"
            )
            db_session.add(comment)
            await db_session.flush()
            comment_ids.append(comment.id)
        await db_session.commit()

        logger.debug(f"Удаление всех комментариев поста {test_post.id}")
        await comment_crud.delete_by_post(db_session, test_post.id)

        # Проверяем что удалены из БД
        comments = await comment_crud.get_all_by_post(db_session, test_post.id)
        assert len(comments) == 0

        logger.info("✅ Тест test_delete_by_post пройден")