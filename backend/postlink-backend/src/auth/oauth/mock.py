# src/auth/oauth/mock.py
"""
Mock-адаптеры для Яндекс и VK. Реальные HTTP-вызовы к провайдерам —
задачи #42 (Яндекс) и #43 (VK). Здесь — заглушки с фиксированным
поведением, достаточные чтобы протестировать весь caркас
create-or-login (issue #41) без живых кредов.

Переключение mock → реальный адаптер — замена значения в registry.py,
service-слой (SocialAuthService) не знает, mock перед ним или нет.
"""
import uuid

from src.auth.oauth.base import OAuthAdapter
from src.schemas.social_auth import OAuthUserInfo, SocialProvider


class YandexMockAdapter(OAuthAdapter):
    """
    Mock для Яндекса. По умолчанию отдаёт email — большинство реальных
    Яндекс-аккаунтов имеют email (это основной способ входа в Яндекс).
    Кейс "Яндекс без email" в issue помечен как edge case, который
    в реальном OAuth-flow не создаёт пользователя (redirect на
    status=error&code=provider_email_required) — см. YandexNoEmailMockAdapter
    ниже для явного теста этого сценария.
    """
    provider_name = "yandex"

    async def build_authorize_url(self, state: str) -> str:
        return f"https://oauth.yandex.ru/authorize?mock=true&state={state}"

    async def exchange_code_for_user_info(
        self, code: str, state: str, device_id: str | None = None
    ) -> OAuthUserInfo:
        # Детерминированный "профиль" на основе code — удобно для тестов:
        # один и тот же code всегда даёт одного и того же mock-пользователя,
        # что нужно для теста "повторный вход по той же identity".
        return OAuthUserInfo(
            provider=SocialProvider.yandex,
            provider_user_id=f"yandex_mock_{code}",
            email=f"yandex_user_{code}@yandex.ru",
            display_name=f"Yandex User {code}",
        )


class YandexNoEmailMockAdapter(OAuthAdapter):
    """
    Отдельный mock-адаптер для явного теста кейса "Яндекс без email".
    В реальности Яндекс может не отдать email, если у пользователя
    в профиле стоит скрытие почты — редкий, но валидный случай.
    Используется только в тестах (test_social_auth.py), не подключается
    в registry.py как рабочий адаптер для /auth/oauth/yandex/*.
    """
    provider_name = "yandex"

    async def build_authorize_url(self, state: str) -> str:
        return f"https://oauth.yandex.ru/authorize?mock=true&state={state}"

    async def exchange_code_for_user_info(
        self, code: str, state: str, device_id: str | None = None
    ) -> OAuthUserInfo:
        return OAuthUserInfo(
            provider=SocialProvider.yandex,
            provider_user_id=f"yandex_mock_noemail_{code}",
            email=None,
            display_name=f"Yandex User {code}",
        )


class VkMockAdapter(OAuthAdapter):
    """
    Mock для VK. По умолчанию email отсутствует — это отражает реальную
    специфику VK ID: email не гарантирован в ответе токена, в отличие
    от Яндекса. Полная pending-логика (redirect на complete-email с
    one-time токеном, дальнейший POST complete-email) — задача #43.
    Здесь адаптер только возвращает OAuthUserInfo с email=None;
    решение "что делать при email=None" принимает SocialAuthService,
    не адаптер.
    """
    provider_name = "vk"

    async def build_authorize_url(self, state: str) -> str:
        return f"https://id.vk.ru/authorize?mock=true&state={state}"

    async def exchange_code_for_user_info(
        self, code: str, state: str, device_id: str | None = None
    ) -> OAuthUserInfo:
        return OAuthUserInfo(
            provider=SocialProvider.vk,
            provider_user_id=f"vk_mock_{code}",
            email=None,
            display_name=f"VK User {code}",
        )


class VkMockAdapterWithEmail(OAuthAdapter):
    """
    Отдельный mock для теста happy-path VK С email — не все VK-аккаунты
    его скрывают. Используется в тестах, не подключается в registry.py.
    """
    provider_name = "vk"

    async def build_authorize_url(self, state: str) -> str:
        return f"https://id.vk.ru/authorize?mock=true&state={state}"

    async def exchange_code_for_user_info(
        self, code: str, state: str, device_id: str | None = None
    ) -> OAuthUserInfo:
        return OAuthUserInfo(
            provider=SocialProvider.vk,
            provider_user_id=f"vk_mock_email_{code}",
            email=f"vk_user_{code}@vk.com",
            display_name=f"VK User {code}",
        )
