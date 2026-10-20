import logging
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from src.core.config import settings
from src.core.minio_client import delete_objects_by_prefix, delete_post_image_objects
from src.core.redis import redis_client
from src.crud.comment import comment_crud
from src.crud.post import post_crud
from src.models.user import User
from src.websocket.chat_handler import ChatHandler

logger = logging.getLogger(__name__)


async def cleanup_post_storage(post_id: UUID, image_urls: list[str] | None) -> None:
    """Очистить Redis-чат и файлы изображений поста в MinIO."""
    chat = ChatHandler(redis_client)
    try:
        await chat.clear_chat(str(post_id))
    except Exception as exc:
        logger.warning("Failed to clear Redis chat for post %s: %s", post_id, exc)

    try:
        await delete_post_image_objects(settings.MINIO_BUCKET_NAME, image_urls or [])
    except Exception as exc:
        logger.warning("Failed to delete MinIO images for post %s: %s", post_id, exc)


async def cleanup_user_account_data(db: AsyncSession, user: User) -> None:
    """Очистить внешние данные пользователя перед hard delete из PostgreSQL."""
    posts = await post_crud.get_all_by_author_id(db, user.id)
    own_post_ids = {post.id for post in posts}

    for post in posts:
        await cleanup_post_storage(post.id, post.image_urls)

    chat = ChatHandler(redis_client)
    comments = await comment_crud.get_all_by_user_id(db, user.id)
    for comment in comments:
        if comment.post_id in own_post_ids:
            continue
        try:
            await chat.delete_message(str(comment.post_id), comment.redis_message_id)
        except Exception as exc:
            logger.warning(
                "Failed to delete Redis message %s for user %s: %s",
                comment.redis_message_id,
                user.id,
                exc,
            )

    try:
        await redis_client.delete(f"chat_rate:{user.id}")
    except Exception as exc:
        logger.warning("Failed to delete chat rate key for user %s: %s", user.id, exc)

    if user.avatar_url:
        try:
            await delete_objects_by_prefix(settings.MINIO_BUCKET_NAME, f"avatars/{user.id}")
        except Exception as exc:
            logger.warning("Failed to delete avatar for user %s: %s", user.id, exc)
