# src/schemas/notification.py
from pydantic import BaseModel
from uuid import UUID
from datetime import datetime
from typing import Optional, List


class NotificationResponse(BaseModel):
    id: UUID
    title: str
    body: Optional[str] = None
    url: str
    is_read: bool
    created_at: datetime
    event_type: Optional[str] = None

    class Config:
        from_attributes = True


class NotificationInboxResponse(BaseModel):
    """Ответ GET /notifications/inbox — контракт по issue #58."""
    items: List[NotificationResponse]
    unread_count: int
    total: int


class MarkAllReadResponse(BaseModel):
    """Ответ POST /notifications/mark-all-read."""
    updated_count: int
    unread_count: int  # всегда 0 после успешного выполнения


class MarkReadResponse(BaseModel):
    """Ответ PATCH /notifications/{id}/read."""
    notification: NotificationResponse
    unread_count: int
