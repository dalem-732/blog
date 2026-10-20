# tests/test_auth/test_vk_adapter.py
"""
Unit-тесты реального VkAdapter (issue #43) — изолированно от каркаса
create-or-login. Проверяем PKCE (S256 + Redis), обмен code→token→profile
и явные ошибки при сбоях. HTTP и Redis мокаются.
"""
import base64
import hashlib
import httpx
import pytest
from unittest.mock import patch, AsyncMock, MagicMock
from urllib.parse import parse_qsl, urlsplit

from src.auth.oauth.vk import VkAdapter, VkOAuthError, _pkce_key
from src.schemas.social_auth import SocialProvider

pytestmark = pytest.mark.asyncio


def _mock_response(status_code: int, json_data: dict, text: str = "") -> MagicMock:
    resp = MagicMock()
    resp.status_code = status_code
    resp.json.return_value = json_data
    resp.text = text or str(json_data)
    return resp


def _s256_challenge(verifier: str) -> str:
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


class TestBuildAuthorizeUrl:

    async def test_contains_pkce_and_scope_params(self):
        adapter = VkAdapter()
        mock_redis = AsyncMock()

        with patch("src.auth.oauth.vk.redis_client", mock_redis):
            url = await adapter.build_authorize_url(state="test-state-vk")

        assert url.startswith("https://id.vk.ru/authorize?")
        parsed = dict(parse_qsl(urlsplit(url).query))
        assert parsed["response_type"] == "code"
        assert parsed["state"] == "test-state-vk"
        assert parsed["scope"] == "email vkid.personal_info"
        assert parsed["code_challenge_method"] == "S256"
        assert "code_challenge" in parsed

        mock_redis.set.assert_awaited_once()
        set_args = mock_redis.set.await_args
        assert set_args.args[0] == _pkce_key("test-state-vk")
        verifier = set_args.args[1]
        assert 43 <= len(verifier) <= 128
        assert parsed["code_challenge"] == _s256_challenge(verifier)

    async def test_pkce_challenge_matches_s256_of_stored_verifier(self):
        """Математическая сверка: challenge в URL = BASE64URL(SHA256(verifier))."""
        adapter = VkAdapter()
        mock_redis = AsyncMock()

        with patch("src.auth.oauth.vk.redis_client", mock_redis):
            url = await adapter.build_authorize_url(state="s256-check")

        verifier = mock_redis.set.await_args.args[1]
        challenge = dict(parse_qsl(urlsplit(url).query))["code_challenge"]
        assert challenge == _s256_challenge(verifier)


class TestExchangeCodeForUserInfo:

    async def test_success_full_profile_with_email_and_avatar(self):
        adapter = VkAdapter()
        mock_redis = AsyncMock()
        mock_redis.get.return_value = "test-verifier-value"

        token_response = _mock_response(200, {"access_token": "vk-access-token"})
        profile_response = _mock_response(200, {
            "user": {
                "user_id": "987654321",
                "email": "user@vk.com",
                "first_name": "Ivan",
                "last_name": "Petrov",
                "avatar": "https://vk.com/avatar.jpg",
            },
        })

        with patch("src.auth.oauth.vk.redis_client", mock_redis):
            with patch("httpx.AsyncClient") as mock_client_cls:
                mock_client = AsyncMock()
                mock_client.post.side_effect = [token_response, profile_response]
                mock_client_cls.return_value.__aenter__.return_value = mock_client

                user_info = await adapter.exchange_code_for_user_info(
                    "some-code", "test-state", device_id="device-123",
                )

        assert user_info.provider == SocialProvider.vk
        assert user_info.provider_user_id == "987654321"
        assert user_info.email == "user@vk.com"
        assert user_info.display_name == "Ivan Petrov"
        assert user_info.avatar_url == "https://vk.com/avatar.jpg"
        mock_redis.delete.assert_awaited_once_with(_pkce_key("test-state"))

    async def test_profile_without_email(self):
        adapter = VkAdapter()
        mock_redis = AsyncMock()
        mock_redis.get.return_value = "test-verifier-value"

        token_response = _mock_response(200, {"access_token": "vk-access-token"})
        profile_response = _mock_response(200, {
            "user": {
                "user_id": "111",
                "first_name": "No",
                "last_name": "Email",
            },
        })

        with patch("src.auth.oauth.vk.redis_client", mock_redis):
            with patch("httpx.AsyncClient") as mock_client_cls:
                mock_client = AsyncMock()
                mock_client.post.side_effect = [token_response, profile_response]
                mock_client_cls.return_value.__aenter__.return_value = mock_client

                user_info = await adapter.exchange_code_for_user_info(
                    "some-code", "st", device_id="dev",
                )

        assert user_info.email is None
        assert user_info.display_name == "No Email"

    async def test_missing_pkce_verifier_raises(self):
        adapter = VkAdapter()
        mock_redis = AsyncMock()
        mock_redis.get.return_value = None

        with patch("src.auth.oauth.vk.redis_client", mock_redis):
            with pytest.raises(VkOAuthError):
                await adapter.exchange_code_for_user_info(
                    "code", "missing-state", device_id="dev",
                )

    async def test_missing_device_id_raises(self):
        adapter = VkAdapter()
        mock_redis = AsyncMock()
        mock_redis.get.return_value = "verifier"

        with patch("src.auth.oauth.vk.redis_client", mock_redis):
            with pytest.raises(VkOAuthError):
                await adapter.exchange_code_for_user_info("code", "st", device_id=None)

    async def test_token_exchange_non_200_raises(self):
        adapter = VkAdapter()
        mock_redis = AsyncMock()
        mock_redis.get.return_value = "verifier"
        token_response = _mock_response(400, {"error": "invalid_grant"})

        with patch("src.auth.oauth.vk.redis_client", mock_redis):
            with patch("httpx.AsyncClient") as mock_client_cls:
                mock_client = AsyncMock()
                mock_client.post.return_value = token_response
                mock_client_cls.return_value.__aenter__.return_value = mock_client

                with pytest.raises(VkOAuthError):
                    await adapter.exchange_code_for_user_info(
                        "bad-code", "st", device_id="dev",
                    )

    async def test_token_response_missing_access_token_raises(self):
        adapter = VkAdapter()
        mock_redis = AsyncMock()
        mock_redis.get.return_value = "verifier"
        token_response = _mock_response(200, {"token_type": "bearer"})

        with patch("src.auth.oauth.vk.redis_client", mock_redis):
            with patch("httpx.AsyncClient") as mock_client_cls:
                mock_client = AsyncMock()
                mock_client.post.return_value = token_response
                mock_client_cls.return_value.__aenter__.return_value = mock_client

                with pytest.raises(VkOAuthError):
                    await adapter.exchange_code_for_user_info(
                        "code", "st", device_id="dev",
                    )

    async def test_token_exchange_network_error_raises(self):
        adapter = VkAdapter()
        mock_redis = AsyncMock()
        mock_redis.get.return_value = "verifier"

        with patch("src.auth.oauth.vk.redis_client", mock_redis):
            with patch("httpx.AsyncClient") as mock_client_cls:
                mock_client = AsyncMock()
                mock_client.post.side_effect = httpx.ConnectError("connection failed")
                mock_client_cls.return_value.__aenter__.return_value = mock_client

                with pytest.raises(VkOAuthError):
                    await adapter.exchange_code_for_user_info(
                        "code", "st", device_id="dev",
                    )

    async def test_profile_fetch_non_200_raises(self):
        adapter = VkAdapter()
        mock_redis = AsyncMock()
        mock_redis.get.return_value = "verifier"
        token_response = _mock_response(200, {"access_token": "tok"})
        profile_response = _mock_response(401, {"error": "unauthorized"})

        with patch("src.auth.oauth.vk.redis_client", mock_redis):
            with patch("httpx.AsyncClient") as mock_client_cls:
                mock_client = AsyncMock()
                mock_client.post.side_effect = [token_response, profile_response]
                mock_client_cls.return_value.__aenter__.return_value = mock_client

                with pytest.raises(VkOAuthError):
                    await adapter.exchange_code_for_user_info(
                        "code", "st", device_id="dev",
                    )

    async def test_profile_missing_user_id_raises(self):
        adapter = VkAdapter()
        mock_redis = AsyncMock()
        mock_redis.get.return_value = "verifier"
        token_response = _mock_response(200, {"access_token": "tok"})
        profile_response = _mock_response(200, {"user": {"email": "x@vk.com"}})

        with patch("src.auth.oauth.vk.redis_client", mock_redis):
            with patch("httpx.AsyncClient") as mock_client_cls:
                mock_client = AsyncMock()
                mock_client.post.side_effect = [token_response, profile_response]
                mock_client_cls.return_value.__aenter__.return_value = mock_client

                with pytest.raises(VkOAuthError):
                    await adapter.exchange_code_for_user_info(
                        "code", "st", device_id="dev",
                    )
