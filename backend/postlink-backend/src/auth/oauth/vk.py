# src/auth/oauth/vk.py
"""
Реальный provider adapter для VK ID (issue #43, после #42).

VK ID (id.vk.ru) — OAuth 2.1 + обязательный PKCE, в отличие от Яндекса.
Три момента, которых нет у Яндекса:
  1. PKCE: code_verifier генерируется на /start, code_challenge (S256)
     уходит в authorize URL; verifier нужен обратно на /callback —
     хранится в Redis по ключу, производному от state (тот же state,
     что и общий oauth_state:{state} каркаса #41, но отдельный namespace,
     чтобы не завязываться на формат общего CSRF-стейта).
  2. device_id: VK возвращает его в query своего callback-редиректа
     (вместе с code/state) и требует обратно при обмене кода на токен.
  3. Профиль без email — обычный случай для VK (в отличие от Яндекса),
     обрабатывается веткой pending в create_or_login (issue #43, п.
     "VK без email").

[ВАЖНО, отметить при получении реальных кредов #44] Точные имена полей
в ответах id.vk.ru/oauth2/auth и id.vk.ru/oauth2/user_info собраны по
открытой документации и сторонним референсным реализациям (нет доступа
к живому VK ID приложению для проверки — регистрация app вне скоупа
этого issue). Структура ответа профиля предполагается вложенной
(`{"user": {...}}`) по образцу текущей публичной документации VK ID;
имеет смысл сверить при первом реальном тесте с настоящими кредами.
"""
import base64
import hashlib
import logging
import secrets
from typing import Optional
from urllib.parse import urlencode

import httpx

from src.auth.oauth.base import OAuthAdapter
from src.core.config import settings
from src.core.redis import redis_client
from src.schemas.social_auth import OAuthUserInfo, SocialProvider

logger = logging.getLogger(__name__)

VK_AUTHORIZE_URL = "https://id.vk.ru/authorize"
VK_TOKEN_URL = "https://id.vk.ru/oauth2/auth"
VK_USER_INFO_URL = "https://id.vk.ru/oauth2/user_info"

# email обязателен для happy path (создание/автолинковка сразу).
# vkid.personal_info — best effort (имя, аватар); в отличие от Яндекса
# VK ID в текущей практике не разделяет обязательный/опциональный scope
# отдельным параметром — оба идут одним списком через пробел. Разбор
# конкретных ограничений consent-экрана VK — уточнить при #44.
VK_SCOPE = "email vkid.personal_info"

# PKCE verifier живёт ровно столько же, сколько state в общем каркасе —
# оба должны истечь одновременно, иначе можно успешно пройти state-check,
# но verifier уже потерян (или наоборот).
_PKCE_TTL_SECONDS = settings.OAUTH_STATE_TTL_SECONDS


class VkOAuthError(Exception):
    """Обмен code на профиль не удался (сеть, невалидный code/verifier, ответ VK с ошибкой)."""


def _pkce_key(state: str) -> str:
    return f"oauth_pkce:vk:{state}"


def _generate_pkce_pair() -> tuple[str, str]:
    """
    code_verifier: 43-128 символов, urlsafe (RFC 7636).
    token_urlsafe(64) даёт ~86 символов — в допустимом диапазоне.
    code_challenge = BASE64URL-ENCODE(SHA256(code_verifier)), без padding.
    """
    verifier = secrets.token_urlsafe(64)
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
    return verifier, challenge


class VkAdapter(OAuthAdapter):
    provider_name = "vk"

    def _redirect_uri(self) -> str:
        return f"{settings.BACKEND_PUBLIC_URL.rstrip('/')}/auth/oauth/vk/callback"

    async def build_authorize_url(self, state: str) -> str:
        verifier, challenge = _generate_pkce_pair()
        # Пишем verifier синхронно (await) ДО того, как отдать URL наружу —
        # см. обоснование в base.py: fire-and-forget здесь создавал бы
        # гонку между записью в Redis и пользователем, успевающим пройти
        # логин на VK и вернуться на /callback.
        await redis_client.set(_pkce_key(state), verifier, ex=_PKCE_TTL_SECONDS)

        params = {
            "response_type": "code",
            "client_id": settings.VK_OAUTH_CLIENT_ID,
            "redirect_uri": self._redirect_uri(),
            "scope": VK_SCOPE,
            "state": state,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
        }
        return f"{VK_AUTHORIZE_URL}?{urlencode(params)}"

    async def exchange_code_for_user_info(
        self, code: str, state: str, device_id: Optional[str] = None
    ) -> OAuthUserInfo:
        verifier = await redis_client.get(_pkce_key(state))
        if not verifier:
            logger.warning("VK PKCE verifier not found or expired for state=%s", state)
            raise VkOAuthError("PKCE verifier expired or not found")
        await redis_client.delete(_pkce_key(state))

        if not device_id:
            # VK ID требует device_id при обмене — без него токен-эндпоинт
            # гарантированно отклонит запрос. Явная ошибка здесь понятнее,
            # чем невнятный 400 от VK на следующем шаге.
            logger.warning("VK callback missing required device_id: state=%s", state)
            raise VkOAuthError("Missing device_id from VK callback")

        access_token = await self._exchange_code_for_token(code, verifier, device_id, state)
        return await self._fetch_user_info(access_token)

    async def _exchange_code_for_token(
        self, code: str, code_verifier: str, device_id: str, state: str
    ) -> str:
        async with httpx.AsyncClient(timeout=10) as client:
            try:
                response = await client.post(
                    VK_TOKEN_URL,
                    data={
                        "grant_type": "authorization_code",
                        "code": code,
                        "code_verifier": code_verifier,
                        "client_id": settings.VK_OAUTH_CLIENT_ID,
                        "device_id": device_id,
                        "redirect_uri": self._redirect_uri(),
                        "state": state,
                    },
                    headers={"Content-Type": "application/x-www-form-urlencoded"},
                )
            except httpx.HTTPError as exc:
                logger.error("VK token exchange network error: %s", exc)
                raise VkOAuthError("Failed to reach VK token endpoint") from exc

        if response.status_code != 200:
            logger.warning(
                "VK token exchange failed: status=%s body=%s",
                response.status_code, response.text[:500],
            )
            raise VkOAuthError(f"VK token endpoint returned {response.status_code}")

        payload = response.json()
        access_token = payload.get("access_token")
        if not access_token:
            logger.warning("VK token response missing access_token")
            raise VkOAuthError("VK token response missing access_token")

        return access_token

    async def _fetch_user_info(self, access_token: str) -> OAuthUserInfo:
        async with httpx.AsyncClient(timeout=10) as client:
            try:
                response = await client.post(
                    VK_USER_INFO_URL,
                    data={
                        "access_token": access_token,
                        "client_id": settings.VK_OAUTH_CLIENT_ID,
                    },
                    headers={"Content-Type": "application/x-www-form-urlencoded"},
                )
            except httpx.HTTPError as exc:
                logger.error("VK profile fetch network error: %s", exc)
                raise VkOAuthError("Failed to reach VK profile endpoint") from exc

        if response.status_code != 200:
            logger.warning(
                "VK profile fetch failed: status=%s body=%s",
                response.status_code, response.text[:500],
            )
            raise VkOAuthError(f"VK profile endpoint returned {response.status_code}")

        payload = response.json()
        # Предполагаемая структура ответа — {"user": {...}}, см. docstring
        # модуля про неподтверждённость точных полей без живых кредов.
        user = payload.get("user") or payload

        provider_user_id = user.get("user_id") or user.get("id")
        if not provider_user_id:
            logger.error("VK profile response missing user_id: %s", payload)
            raise VkOAuthError("VK profile response missing user_id")

        email = user.get("email") or payload.get("email")

        first_name = user.get("first_name", "")
        last_name = user.get("last_name", "")
        display_name = (f"{first_name} {last_name}".strip()) or None

        avatar_url = user.get("avatar") or user.get("avatar_url")

        return OAuthUserInfo(
            provider=SocialProvider.vk,
            provider_user_id=str(provider_user_id),
            email=email,
            display_name=display_name,
            avatar_url=avatar_url,
        )
