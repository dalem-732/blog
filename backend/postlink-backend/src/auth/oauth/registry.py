# src/auth/oauth/registry.py
"""
Реестр provider adapters. Единственное место в проекте, где явно
указано, какой адаптер обслуживает какого провайдера.

Переключение с mock на реальный адаптер (issue #42 для Яндекса,
#43 для VK) — правка только этого файла, ни service слой
(SocialAuthService), ни роуты (routes/auth.py) не меняются.
"""
from src.auth.oauth.base import OAuthAdapter
from src.auth.oauth.yandex import YandexAdapter
from src.auth.oauth.vk import VkAdapter

OAUTH_ADAPTERS: dict[str, OAuthAdapter] = {
    "yandex": YandexAdapter(),
    "vk": VkAdapter(),
}


def get_oauth_adapter(provider: str) -> OAuthAdapter | None:
    """Вернуть адаптер по имени провайдера или None, если не поддерживается."""
    return OAUTH_ADAPTERS.get(provider)
