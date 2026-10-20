from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID
import logging
from typing import List

from src.core.database import get_db
from src.core.redis import redis_client
from src.schemas.comment import CommentResponse, CommentCreate, CommentCreateRequest
from src.crud import comment_crud, post_crud
from src.auth.dependencies import require_admin, require_current_user
from src.models.user import User
from src.websocket.manager import manager
from src.websocket.chat_handler import ChatHandler

router = APIRouter(tags=["Comments"])
logger = logging.getLogger(__name__)


@router.delete("/comments/{message_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_comment(
        message_id: str,
        post_id: UUID,
        current_user: User = Depends(require_admin),
        db: AsyncSession = Depends(get_db)
):
    """Удалить комментарий (только для админа)"""
    logger.info(f"Admin {current_user.id} attempting to delete comment {message_id} from post {post_id}")

    post = await post_crud.get_by_id(db, post_id)
    if not post:
        logger.warning(f"Post {post_id} not found for comment deletion by admin {current_user.id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Post not found"
        )

    comments = await comment_crud.get_all_by_post(db, post_id)
    comment_to_delete = next(
        (c for c in comments if c.redis_message_id == message_id),
        None
    )

    if not comment_to_delete:
        logger.warning(f"Comment {message_id} not found in post {post_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Comment not found"
        )

    await comment_crud.delete(db, comment_to_delete.id)
    logger.info(f"Comment {message_id} deleted from PostgreSQL by admin {current_user.id}")

    # Удаляем из Redis через WebSocket
    # [FIX] delete_message() после MR4 принимает только (post_id, message_id) —
    # параметр is_admin убран, права проверяются на уровне роута (require_admin выше).
    chat_handler = ChatHandler(redis_client)
    deleted = await chat_handler.delete_message(str(post_id), message_id)
    if deleted:
        logger.info(f"Comment {message_id} deleted from Redis by admin {current_user.id}")
    else:
        logger.warning(f"Comment {message_id} not found in Redis")

    # Оповещаем всех через WebSocket
    await manager.broadcast(str(post_id), {
        "type": "delete",
        "message_id": message_id
    })
    logger.info(f"Delete notification broadcast for comment {message_id} in post {post_id}")

    return None


@router.get("/posts/{post_id}/comments", response_model=List[CommentResponse])
async def get_post_comments(
        post_id: UUID,
        db: AsyncSession = Depends(get_db)
):
    """Получить все комментарии к посту"""
    logger.info(f"Fetching comments for post: {post_id}")

    post = await post_crud.get_by_id(db, post_id)
    if not post:
        logger.warning(f"Comments requested for non-existent post: {post_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Post not found"
        )

    comments = await comment_crud.get_all_by_post(db, post_id)
    logger.info(f"Found {len(comments)} comments for post: {post_id}")

    result = []
    for comment in comments:
        # Получаем пользователя для username и avatar
        from src.crud.user import user_crud
        user = await user_crud.get_by_id(db, comment.user_id)

        result.append(CommentResponse(
            id=comment.id,
            post_id=comment.post_id,
            user_id=comment.user_id,
            redis_message_id=comment.redis_message_id,
            created_at=comment.created_at,
            username=user.username if user else "unknown",
            avatar_url=user.avatar_url if user else None
        ))

    return result


@router.post("/comments", response_model=CommentResponse, status_code=status.HTTP_201_CREATED)
async def create_comment(
        comment_data: CommentCreateRequest,
        current_user: User = Depends(require_current_user),
        db: AsyncSession = Depends(get_db)
):
    """
    Создать комментарий (обычно через WebSocket).

    [FIX audit] Раньше эндпоинт не требовал авторизации вообще, а
    user_id брался напрямую из тела запроса — любой мог без токена
    создать запись комментария от имени произвольного пользователя.
    Теперь: (1) обязательна авторизация (require_current_user),
    (2) автор — всегда current_user, клиентский user_id больше не
    принимается и не может быть подделан.
    """
    logger.info(f"Creating comment for post {comment_data.post_id} by user {current_user.id}")

    post = await post_crud.get_by_id(db, comment_data.post_id)
    if not post:
        logger.warning(f"Comment creation attempted for non-existent post {comment_data.post_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Post not found"
        )

    comment = await comment_crud.create(
        db,
        CommentCreate(
            post_id=comment_data.post_id,
            user_id=current_user.id,
            redis_message_id=comment_data.redis_message_id,
        ),
    )
    logger.info(f"Comment created with id {comment.id}, redis_message_id: {comment.redis_message_id}")

    # [FIX issue #38] CommentResponse требует обязательное поле username.
    # Раньше username подгружался отдельным запросом к БД по comment.user_id;
    # теперь автор — всегда current_user (см. фикс выше), лишний запрос не нужен.
    return CommentResponse(
        id=comment.id,
        post_id=comment.post_id,
        user_id=comment.user_id,
        redis_message_id=comment.redis_message_id,
        created_at=comment.created_at,
        username=current_user.username,
        avatar_url=current_user.avatar_url
    )