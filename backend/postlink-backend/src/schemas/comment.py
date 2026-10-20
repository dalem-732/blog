# src/schemas/comment.py
from pydantic import BaseModel, Field
from typing import Optional
from uuid import UUID
from datetime import datetime


class CommentBase(BaseModel):
    post_id: UUID
    user_id: UUID
    redis_message_id: str = Field(..., min_length=1, max_length=255)


class CommentCreate(CommentBase):
    pass


class CommentCreateRequest(BaseModel):
    """
    [FIX audit] Схема для публичного POST /comments.

    В отличие от CommentCreate — без user_id: автора комментария
    определяет сервер по текущей сессии (require_current_user),
    а не клиент через тело запроса. Иначе любой мог прислать чужой
    user_id и создать комментарий от имени другого пользователя.
    """
    post_id: UUID
    redis_message_id: str = Field(..., min_length=1, max_length=255)


class CommentUpdate(BaseModel):
    """Обновление комментария (только разрешенные поля)"""
    redis_message_id: Optional[str] = Field(None, min_length=1, max_length=255)


class CommentResponse(CommentBase):
    id: int
    created_at: datetime
    username: str
    avatar_url: Optional[str] = None

    model_config = {
        "from_attributes": True
    }