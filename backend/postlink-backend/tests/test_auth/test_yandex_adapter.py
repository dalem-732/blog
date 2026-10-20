# tests/test_auth/test_yandex_adapter.py
"""
Unit-тесты реального YandexAdapter (issue #42) — изолированно от каркаса
create-or-login (тот уже покрыт tests/test_routes/test_social_auth.py
через OAuthUserInfo напрямую). Здесь проверяем именно то, что #42
добавляет поверх #41: реальные HTTP-вызовы к oauth.yandex.ru/token и
login.yandex.ru/info и корректный маппинг ответа Яндекса в OAuthUserInfo.

HTTP не выполняется по-настоящему — мокаем httpx.AsyncClient.post/get.
"""
import httpx
import pytest
from unittest.mock import patch, AsyncMock, MagicMock
from urllib.parse import parse_qsl, urlsplit

from src.auth.oauth.yandex import YandexAdapter, YandexOAuthError
from src.schemas.social_auth import SocialProvider

pytestmark = pytest.mark.asyncio


def _mock_response(status_code: int, json_data: dict, text: str = "") -> MagicMock:
    resp = MagicMock()
    resp.status_code = status_code
    resp.json.return_value = json_data
    resp.text = text or str(json_data)
    return resp


class TestBuildAuthorizeUrl:

    @pytest.mark.asyncio
    async def test_contains_required_params(self):
        adapter = YandexAdapter()
        url = await adapter.build_authorize_url(state="test-state-123")

        assert url.startswith("https://oauth.yandex.ru/authorize?")
        assert "response_type=code" in url
        assert "state=test-state-123" in url

        parsed = dict(parse_qsl(urlsplit(url).query))
        # scope — только обязательный email, не best-effort права
        assert parsed["scope"] == "login:email"
        # info/avatar — именно в optional_scope, иначе Яндекс требует
        # согласия на них наравне с email (нельзя войти, отказавшись)
        assert "optional_scope" in parsed
        optional_scopes = set(parsed["optional_scope"].split())
        assert optional_scopes == {"login:info", "login:avatar"}


class TestExchangeCodeForUserInfo:

    async def test_success_full_profile_with_avatar(self):
        """Успешный обмен: email, display_name, аватар — всё замаплено."""
        adapter = YandexAdapter()

        token_response = _mock_response(200, {"access_token": "test-access-token"})
        profile_response = _mock_response(200, {
            "id": "1234567890",
            "default_email": "user@yandex.ru",
            "display_name": "Ivan Ivanov",
            "login": "ivan.ivanov",
            "is_avatar_empty": False,
            "default_avatar_id": "abc123",
        })

        with patch("httpx.AsyncClient") as mock_client_cls:
            mock_client = AsyncMock()
            mock_client.post.return_value = token_response
            mock_client.get.return_value = profile_response
            mock_client_cls.return_value.__aenter__.return_value = mock_client

            user_info = await adapter.exchange_code_for_user_info("some-code", "unused-state")

        assert user_info.provider == SocialProvider.yandex
        assert user_info.provider_user_id == "1234567890"
        assert user_info.email == "user@yandex.ru"
        assert user_info.display_name == "Ivan Ivanov"
        assert user_info.avatar_url == "https://avatars.yandex.net/get-yapic/abc123/islands-200"

    async def test_profile_without_email(self):
        """
        Яндекс не отдал default_email (скрыт в настройках профиля) —
        адаптер не падает, просто email=None. Решение "что делать дальше"
        принимает create_or_login (SocialCallbackErrorCode.provider_email_required),
        не адаптер.
        """
        adapter = YandexAdapter()

        token_response = _mock_response(200, {"access_token": "test-access-token"})
        profile_response = _mock_response(200, {
            "id": "1234567890",
            "login": "ivan.ivanov",
            "is_avatar_empty": True,
        })

        with patch("httpx.AsyncClient") as mock_client_cls:
            mock_client = AsyncMock()
            mock_client.post.return_value = token_response
            mock_client.get.return_value = profile_response
            mock_client_cls.return_value.__aenter__.return_value = mock_client

            user_info = await adapter.exchange_code_for_user_info("some-code", "unused-state")

        assert user_info.email is None
        assert user_info.avatar_url is None
        # display_name падает обратно на login, если display_name/real_name нет
        assert user_info.display_name == "ivan.ivanov"

    async def test_profile_avatar_empty_flag_true_ignores_avatar_id(self):
        """is_avatar_empty=True — аватар не строится, даже если default_avatar_id пришёл."""
        adapter = YandexAdapter()

        token_response = _mock_response(200, {"access_token": "test-access-token"})
        profile_response = _mock_response(200, {
            "id": "1234567890",
            "default_email": "user@yandex.ru",
            "is_avatar_empty": True,
            "default_avatar_id": "should-be-ignored",
        })

        with patch("httpx.AsyncClient") as mock_client_cls:
            mock_client = AsyncMock()
            mock_client.post.return_value = token_response
            mock_client.get.return_value = profile_response
            mock_client_cls.return_value.__aenter__.return_value = mock_client

            user_info = await adapter.exchange_code_for_user_info("some-code", "unused-state")

        assert user_info.avatar_url is None

    async def test_token_exchange_non_200_raises(self):
        """Яндекс отклонил code (невалидный/просроченный) — понятная ошибка, не падение по KeyError."""
        adapter = YandexAdapter()

        token_response = _mock_response(400, {"error": "invalid_grant"})

        with patch("httpx.AsyncClient") as mock_client_cls:
            mock_client = AsyncMock()
            mock_client.post.return_value = token_response
            mock_client_cls.return_value.__aenter__.return_value = mock_client

            with pytest.raises(YandexOAuthError):
                await adapter.exchange_code_for_user_info("bad-code", "unused-state")

    async def test_token_response_missing_access_token_raises(self):
        """Ответ 200, но без access_token в теле — тоже explicit ошибка, не AttributeError дальше по коду."""
        adapter = YandexAdapter()

        token_response = _mock_response(200, {"token_type": "bearer"})

        with patch("httpx.AsyncClient") as mock_client_cls:
            mock_client = AsyncMock()
            mock_client.post.return_value = token_response
            mock_client_cls.return_value.__aenter__.return_value = mock_client

            with pytest.raises(YandexOAuthError):
                await adapter.exchange_code_for_user_info("some-code", "unused-state")

    async def test_token_exchange_network_error_raises(self):
        """Сетевая ошибка при обращении к Яндексу — YandexOAuthError, не необработанное исключение."""
        adapter = YandexAdapter()

        with patch("httpx.AsyncClient") as mock_client_cls:
            mock_client = AsyncMock()
            mock_client.post.side_effect = httpx.ConnectError("connection failed")
            mock_client_cls.return_value.__aenter__.return_value = mock_client

            with pytest.raises(YandexOAuthError):
                await adapter.exchange_code_for_user_info("some-code", "unused-state")

    async def test_profile_fetch_non_200_raises(self):
        """Токен обменялся, но профиль не отдался (access_token отозван между вызовами и т.п.)."""
        adapter = YandexAdapter()

        token_response = _mock_response(200, {"access_token": "test-access-token"})
        profile_response = _mock_response(401, {"error": "unauthorized"})

        with patch("httpx.AsyncClient") as mock_client_cls:
            mock_client = AsyncMock()
            mock_client.post.return_value = token_response
            mock_client.get.return_value = profile_response
            mock_client_cls.return_value.__aenter__.return_value = mock_client

            with pytest.raises(YandexOAuthError):
                await adapter.exchange_code_for_user_info("some-code", "unused-state")

    async def test_profile_missing_id_raises(self):
        """Профиль без id — не доверяем внешнему API вслепую, explicit ошибка вместо битого OAuthUserInfo."""
        adapter = YandexAdapter()

        token_response = _mock_response(200, {"access_token": "test-access-token"})
        profile_response = _mock_response(200, {"default_email": "user@yandex.ru"})

        with patch("httpx.AsyncClient") as mock_client_cls:
            mock_client = AsyncMock()
            mock_client.post.return_value = token_response
            mock_client.get.return_value = profile_response
            mock_client_cls.return_value.__aenter__.return_value = mock_client

            with pytest.raises(YandexOAuthError):
                await adapter.exchange_code_for_user_info("some-code", "unused-state")
