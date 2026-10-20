# src/websocket/inbox_notify.py
"""
Доставка inbox-событий в user-level WebSocket (issue #52).

Ошибки доставки логируются и не откатывают запись в БД / REST-ответ
(тот же принцип, что у Web Push).
"""

from __future__ import annotations

import logging
from uuid import UUID

import sentry_sdk
from sqlalchemy.ext.asyncio import AsyncSession

from src.crud.notification import notification_crud
from src.models.notification import Notification
from src.schemas.notification import NotificationResponse
from src.websocket.user_manager import inbox_manager

logger = logging.getLogger(__name__)


async def notify_inbox_created(db: AsyncSession, notification: Notification) -> None:
    """
    После успешного notification_crud.create — push notification.created
    только соединениям получателя (notification.user_id).
    """
    try:
        unread_count = await notification_crud.get_unread_count(db, notification.user_id)
        payload = {
            "type": "notification.created",
            "notification": NotificationResponse.model_validate(notification).model_dump(
                mode="json"
            ),
            "unread_count": unread_count,
        }
        await inbox_manager.send_to_user(str(notification.user_id), payload)
    except Exception as exc:
        logger.error("Inbox WS notification.created failed: %s", exc)
        sentry_sdk.capture_exception(exc)


async def notify_unread_count_updated(user_id: UUID, unread_count: int) -> None:
    """Синхронизация бейджа между вкладками после mark-read / mark-all-read."""
    try:
        await inbox_manager.send_to_user(
            str(user_id),
            {"type": "unread_count.updated", "unread_count": unread_count},
        )
    except Exception as exc:
        logger.error("Inbox WS unread_count.updated failed: %s", exc)
        sentry_sdk.capture_exception(exc)
