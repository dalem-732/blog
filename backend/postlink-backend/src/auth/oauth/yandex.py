# src/auth/oauth/yandex.py
"""
Реальный provider adapter для Яндекса (issue #42, после каркаса #41).

Два HTTP-вызова к Яндексу на callback:
  1. POST https://oauth.yandex.ru/token — обмен authorization code на access_token.
  2. GET  https://login.yandex.ru/info  — профиль пользователя по access_token.

Регистрация приложения в кабинете Яндекса (issue #44) — вне скоупа этого
файла; YANDEX_OAUTH_CLIENT_ID/SECRET и BACKEND_PUBLIC_URL берутся из
settings и должны быть выставлены в .env для реальной работы.
"""
import logging
from typing import Optional
from urllib.parse import urlencode

import httpx

from src.auth.oauth.base import OAuthAdapter
from src.core.config import settings
from src.schemas.social_auth import OAuthUserInfo, SocialProvider

logger = logging.getLogger(__name__)

YANDEX_AUTHORIZE_URL = "https://oauth.yandex.ru/authorize"
YANDEX_TOKEN_URL = "https://oauth.yandex.ru/token"
YANDEX_INFO_URL = "https://login.yandex.ru/info"

# scope — жёстко обязательные права: без email нельзя ни создать
# пользователя, ни залогинить (create-or-login, п.4 ТЗ). Если положить
# login:info/login:avatar сюда же, Яндекс требует согласия сразу на все —
# пользователь не сможет войти, отказавшись только от best-effort прав.
YANDEX_SCOPE = "login:email"

# optional_scope — best-effort: имя и аватар для более полного профиля.
# Пользователь может их не выдать (отказаться в консенте) — вход всё
# равно пройдёт, просто display_name/avatar_url останутся пустыми.
# Яндекс: права в scope/optional_scope разделяются пробелами (не запятыми);
# иначе invalid_request «optional_scopes содержит недопустимые символы».
YANDEX_OPTIONAL_SCOPE = "login:info login:avatar"


class YandexOAuthError(Exception):
    """Обмен code на профиль не удался (сеть, невалидный code, ответ провайдера с ошибкой)."""


class YandexAdapter(OAuthAdapter):
    provider_name = "yandex"

    def _redirect_uri(self) -> str:
        return f"{settings.BACKEND_PUBLIC_URL.rstrip('/')}/auth/oauth/yandex/callback"

    async def build_authorize_url(self, state: str) -> str:
        # Яндексу не нужен PKCE — метод async только ради единого
        # интерфейса адаптеров (VK требует await для записи verifier
        # в Redis до возврата URL, см. base.py).
        params = {
            "response_type": "code",
            "client_id": settings.YANDEX_OAUTH_CLIENT_ID,
            "redirect_uri": self._redirect_uri(),
            "scope": YANDEX_SCOPE,
            "optional_scope": YANDEX_OPTIONAL_SCOPE,
            "state": state,
        }
        return f"{YANDEX_AUTHORIZE_URL}?{urlencode(params)}"

    async def exchange_code_for_user_info(
        self, code: str, state: str, device_id: Optional[str] = None
    ) -> OAuthUserInfo:
        # state/device_id не нужны Яндексу (нет PKCE) — приняты только
        # ради единого интерфейса адаптеров, см. base.py.
        access_token = await self._exchange_code_for_token(code)
        return await self._fetch_user_info(access_token)

    async def _exchange_code_for_token(self, code: str) -> str:
        async with httpx.AsyncClient(timeout=10) as client:
            try:
                response = await client.post(
                    YANDEX_TOKEN_URL,
                    data={
                        "grant_type": "authorization_code",
                        "code": code,
                        "client_id": settings.YANDEX_OAUTH_CLIENT_ID,
                        "client_secret": settings.YANDEX_OAUTH_CLIENT_SECRET,
                        "redirect_uri": self._redirect_uri(),
                    },
                    headers={"Content-Type": "application/x-www-form-urlencoded"},
                )
            except httpx.HTTPError as exc:
                logger.error("Yandex token exchange network error: %s", exc)
                raise YandexOAuthError("Failed to reach Yandex token endpoint") from exc

        if response.status_code != 200:
            logger.warning(
                "Yandex token exchange failed: status=%s body=%s",
                response.status_code, response.text[:500],
            )
            raise YandexOAuthError(f"Yandex token endpoint returned {response.status_code}")

        payload = response.json()
        access_token = payload.get("access_token")
        if not access_token:
            logger.warning("Yandex token response missing access_token")
            raise YandexOAuthError("Yandex token response missing access_token")

        return access_token

    async def _fetch_user_info(self, access_token: str) -> OAuthUserInfo:
        async with httpx.AsyncClient(timeout=10) as client:
            try:
                response = await client.get(
                    YANDEX_INFO_URL,
                    params={"format": "json"},
                    headers={"Authorization": f"OAuth {access_token}"},
                )
            except httpx.HTTPError as exc:
                logger.error("Yandex profile fetch network error: %s", exc)
                raise YandexOAuthError("Failed to reach Yandex profile endpoint") from exc

        if response.status_code != 200:
            logger.warning(
                "Yandex profile fetch failed: status=%s body=%s",
                response.status_code, response.text[:500],
            )
            raise YandexOAuthError(f"Yandex profile endpoint returned {response.status_code}")

        profile = response.json()

        provider_user_id = profile.get("id")
        if not provider_user_id:
            # Не должно происходить при валидном access_token, но не
            # доверяем внешнему API вслепую — явная ошибка лучше, чем
            # OAuthUserInfo с пустым provider_user_id (сломает identity lookup).
            logger.error("Yandex profile response missing id: %s", profile)
            raise YandexOAuthError("Yandex profile response missing id")

        # default_email отсутствует, если пользователь не подтвердил email
        # в Яндексе, либо приложению не выдан scope login:email. Отсутствие
        # email — штатный, ожидаемый кейс: создание пользователя решает
        # create_or_login (SocialCallbackErrorCode.provider_email_required).
        email = profile.get("default_email")

        avatar_url = None
        if not profile.get("is_avatar_empty", True) and profile.get("default_avatar_id"):
            avatar_url = f"https://avatars.yandex.net/get-yapic/{profile['default_avatar_id']}/islands-200"

        display_name = profile.get("display_name") or profile.get("real_name") or profile.get("login")

        return OAuthUserInfo(
            provider=SocialProvider.yandex,
            provider_user_id=str(provider_user_id),
            email=email,
            display_name=display_name,
            avatar_url=avatar_url,
        )
