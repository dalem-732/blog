from sqlalchemy import Column, String, Boolean, DateTime, ForeignKey, Index
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func
from src.core.database import Base
import uuid


class Notification(Base):
    """
    Inbox-уведомление (не Web Push).

    Отображается в панели колокольчика на фронте, не зависит от push-подписки.
    Существует параллельно с PushSubscription — при комментарии к посту
    уходит и push (если есть подписка), и создаётся эта запись.
    """
    __tablename__ = "notifications"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(200), nullable=False)
    body = Column(String(500), nullable=True)
    url = Column(String(300), nullable=False)
    is_read = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    event_type = Column(String(50), nullable=True)  # напр. "comment_on_post" — для будущего расширения

    __table_args__ = (
        Index("ix_notifications_user_unread_created", "user_id", "is_read", "created_at"),
    )
