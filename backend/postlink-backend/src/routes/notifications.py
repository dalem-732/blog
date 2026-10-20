# src/routes/notifications.py
from fastapi import APIRouter, Depends, HTTPException, Request, Query
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List
from uuid import UUID

from src.core.database import get_db
from src.auth.dependencies import require_current_user
from src.models.user import User
from src.crud.push_subscription import push_subscription_crud
from src.crud.notification import notification_crud
from src.schemas.push_subscription import (
    PushSubscriptionCreate,
    PushSubscriptionResponse,
    PushNotification
)
from src.schemas.notification import (
    NotificationInboxResponse,
    MarkAllReadResponse,
    MarkReadResponse,
)
from src.services.push_service import push_service
from src.core.config import settings
from src.websocket.inbox_notify import notify_unread_count_updated

router = APIRouter(prefix="/notifications", tags=["Notifications"])


# ──────────────────────────────────────────────
# Push-уведомления (существующий функционал — не менялся)
# ──────────────────────────────────────────────

@router.post("/subscribe", response_model=PushSubscriptionResponse)
async def subscribe(
        subscription_data: PushSubscriptionCreate,
        current_user: User = Depends(require_current_user),
        db: AsyncSession = Depends(get_db),
        request: Request = None
):
    """Сохранить подписку на push-уведомления"""
    existing = await push_subscription_crud.get_by_endpoint(db, subscription_data.endpoint)
    if existing:
        existing.is_active = True
        await db.commit()
        return existing

    if not subscription_data.user_agent and request:
        subscription_data.user_agent = request.headers.get("user-agent")

    subscription = await push_subscription_crud.create(db, subscription_data)
    return subscription


@router.delete("/unsubscribe")
async def unsubscribe(
        endpoint: str,
        current_user: User = Depends(require_current_user),
        db: AsyncSession = Depends(get_db)
):
    """Отписаться от push-уведомлений"""
    deleted = await push_subscription_crud.delete(db, endpoint)
    if not deleted:
        raise HTTPException(status_code=404, detail="Subscription not found")
    return {"status": "unsubscribed"}


@router.get("/subscriptions", response_model=List[PushSubscriptionResponse])
async def get_my_subscriptions(
        current_user: User = Depends(require_current_user),
        db: AsyncSession = Depends(get_db)
):
    """Получить все подписки текущего пользователя"""
    subscriptions = await push_subscription_crud.get_by_user(db, current_user.id)
    return subscriptions


@router.post("/test")
async def send_test_notification(
        current_user: User = Depends(require_current_user),
        db: AsyncSession = Depends(get_db)
):
    """Отправить тестовое push-уведомление (для отладки)"""
    notification = PushNotification(
        title="PostLink Test",
        body="Это тестовое push-уведомление! 🚀",
        url="/",
        icon="/icons/icon-192.png"
    )

    results = await push_service.send_to_all_user_subscriptions(
        db, current_user.id, notification, push_subscription_crud
    )

    sent_count = sum(results)
    return {
        "sent": sent_count,
        "total": len(results),
        "results": results
    }


@router.get("/vapid-public-key")
async def get_vapid_public_key():
    """Получить публичный VAPID-ключ для подписки на push-уведомления"""
    return {"public_key": settings.VAPID_PUBLIC_KEY}


# ──────────────────────────────────────────────
# [NEW] Inbox-уведомления (issue #109 + real-time #52)
#
# Отдельная система от Web Push — не требует подписки, не зависит от
# service worker. REST: лента / mark-read. Real-time: WS /notifications/stream.
# ──────────────────────────────────────────────

@router.get("/inbox", response_model=NotificationInboxResponse)
async def get_inbox(
        limit: int = Query(20, ge=1, le=100),
        offset: int = Query(0, ge=0),
        current_user: User = Depends(require_current_user),
        db: AsyncSession = Depends(get_db),
):
    """
    Список inbox-уведомлений текущего пользователя.
    Сортировка created_at DESC. Строго фильтруется по user_id —
    чужие уведомления никогда не возвращаются.
    """
    items, unread_count, total = await notification_crud.get_inbox(
        db, current_user.id, limit=limit, offset=offset
    )
    return NotificationInboxResponse(items=items, unread_count=unread_count, total=total)


@router.post("/mark-all-read", response_model=MarkAllReadResponse)
async def mark_all_read(
        current_user: User = Depends(require_current_user),
        db: AsyncSession = Depends(get_db),
):
    """Пометить все непрочитанные уведомления текущего пользователя."""
    updated_count = await notification_crud.mark_all_read(db, current_user.id)
    # [issue #52] синхронизация бейджа на других вкладках
    await notify_unread_count_updated(current_user.id, 0)
    return MarkAllReadResponse(updated_count=updated_count, unread_count=0)


@router.patch("/{notification_id}/read", response_model=MarkReadResponse)
async def mark_one_read(
        notification_id: UUID,
        current_user: User = Depends(require_current_user),
        db: AsyncSession = Depends(get_db),
):
    """
    Пометить одно уведомление прочитанным.
    Чужой id или несуществующий → 404, без раскрытия факта существования
    записи у другого пользователя.
    """
    notification = await notification_crud.get_by_id_for_user(
        db, notification_id, current_user.id
    )
    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found")

    notification = await notification_crud.mark_read(db, notification)
    unread_count = await notification_crud.get_unread_count(db, current_user.id)
    # [issue #52] синхронизация бейджа на других вкладках
    await notify_unread_count_updated(current_user.id, unread_count)
    return MarkReadResponse(notification=notification, unread_count=unread_count)
