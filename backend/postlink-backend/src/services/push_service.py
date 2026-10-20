# src/services/push_service.py
import logging
from typing import List, Optional
from uuid import UUID
from pywebpush import webpush, WebPushException
from src.core.config import settings
from src.models.push_subscription import PushSubscription
from src.schemas.push_subscription import PushNotification

logger = logging.getLogger(__name__)


class PushNotificationService:
    def __init__(self):
        self.vapid_private_key = settings.VAPID_PRIVATE_KEY
        self.vapid_public_key = settings.VAPID_PUBLIC_KEY
        self.is_enabled = bool(self.vapid_private_key and self.vapid_public_key)

        if not self.is_enabled:
            logger.warning("⚠️ Push notifications disabled: VAPID keys not configured")
        else:
            logger.info("✅ Push notifications enabled")

        self.vapid_claims = {
            "sub": f"mailto:{settings.EMAIL_FROM}"
        }

    async def send_to_user(
            self,
            subscription: PushSubscription,
            notification: PushNotification
    ) -> bool:
        """Отправить уведомление на одну подписку"""
        if not self.is_enabled:
            logger.warning("Push notifications disabled, skipping send")
            return False

        try:
            webpush(
                subscription_info={
                    "endpoint": subscription.endpoint,
                    "keys": subscription.keys,
                },
                data=notification.model_dump_json(),
                vapid_private_key=self.vapid_private_key,
                vapid_claims=self.vapid_claims
            )
            logger.info(f"Push notification sent to {subscription.endpoint}")
            return True
        except WebPushException as e:
            if e.response and e.response.status_code == 410:
                # Подписка истекла, удаляем
                logger.warning(f"Subscription expired: {subscription.endpoint}")
                from src.crud.push_subscription import push_subscription_crud
                from src.core.database import AsyncSessionLocal
                async with AsyncSessionLocal() as db:
                    await push_subscription_crud.delete(db, subscription.endpoint)
            else:
                logger.error(f"Failed to send push: {e}")
            return False
        except Exception as e:
            logger.error(f"Unexpected error sending push: {e}")
            return False

    async def send_to_all_user_subscriptions(
            self,
            db,
            user_id: UUID,
            notification: PushNotification,
            crud
    ) -> List[bool]:
        """Отправить уведомление на все подписки пользователя"""
        if not self.is_enabled:
            logger.warning("Push notifications disabled, skipping")
            return []

        subscriptions = await crud.get_by_user(db, user_id)
        if not subscriptions:
            logger.info(f"No active subscriptions for user {user_id}")
            return []

        results = []
        for sub in subscriptions:
            result = await self.send_to_user(sub, notification)
            results.append(result)

        sent_count = sum(results)
        logger.info(f"Sent {sent_count}/{len(results)} notifications to user {user_id}")
        return results


push_service = PushNotificationService()