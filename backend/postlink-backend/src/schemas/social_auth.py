# src/schemas/social_auth.py
"""
Схемы для OAuth-каркаса (issue "social auth: Подготовка backend-каркаса").
"""
from enum import Enum
from pydantic import BaseModel
from typing import Optional


class SocialProvider(str, Enum):
    """
    Поддерживаемые провайдеры. Строка, а не просто константа —
    Pydantic сам валидирует path-параметр {provider} в OAuth-роутах
    и отдаёт понятный 422 на неизвестное значение вместо падения
    глубже по коду.
    """
    yandex = "yandex"
    vk = "vk"


class SocialCallbackErrorCode(str, Enum):
    """
    Машинные коды ошибок для redirect на SPA:
    /auth/social/callback?status=error&code=<этот_код>

    account_conflict — provider_user_id уже привязан к ДРУГОМУ user_id
        (не должно происходить в норме — конфликт возможен только если
        кто-то напрямую подделал state/callback, т.к. в остальных
        случаях find-by-identity отработал бы раньше).
    provider_email_required — провайдер не отдал email, а provider
        (сейчас: Яндекс) требует email для создания пользователя.
        Для VK это НЕ ошибка — см. complete-email flow ниже (#43).
    pending_token_expired — POST /auth/oauth/vk/complete-email (#43)
        с token, которого нет в Redis (не найден, истёк TTL 15 мин,
        либо уже использован — токен одноразовый).
    """
    account_conflict = "account_conflict"
    provider_email_required = "provider_email_required"
    pending_token_expired = "pending_token_expired"


class OAuthUserInfo(BaseModel):
    """
    Нормализованный профиль пользователя, который provider adapter
    обязан вернуть после обмена code на токен — единый формат
    независимо от того, как конкретный провайдер называет свои поля.

    provider_user_id: обязательное; email: опционально (VK может не отдать).
    """
    provider: SocialProvider
    provider_user_id: str
    email: Optional[str] = None
    # Сырое имя из профиля провайдера — используется только как подсказка
    # при генерации username по правилам п.4, не сохраняется как есть.
    display_name: Optional[str] = None
    # Внешний URL аватара (issue #42, п.3: "avatar URL → users.avatar_url
    # как внешний URL"). Загрузка в MinIO НЕ выполняется — сохраняется
    # ссылка на аватар провайдера как есть.
    avatar_url: Optional[str] = None
