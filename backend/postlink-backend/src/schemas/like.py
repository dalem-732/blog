from pydantic import BaseModel, Field
from uuid import UUID
from datetime import datetime


class LikeBase(BaseModel):
    """Базовая модель для лайков"""
    post_id: UUID
    user_id: UUID


class LikeResponse(LikeBase):
    """Модель ответа для лайка"""
    created_at: datetime

    class Config:
        orm_mode = True


class LikesCountResponse(BaseModel):
    """Модель для ответа с количеством лайков на пост"""
    post_id: UUID
    likes_count: int

    class Config:
        orm_mode = True
