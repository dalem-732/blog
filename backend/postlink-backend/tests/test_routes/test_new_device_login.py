import pytest
from httpx import AsyncClient
from sqlalchemy import select, func
from unittest.mock import patch, AsyncMock

from src.models.login_history import LoginHistory

pytestmark = pytest.mark.asyncio

LOGIN_PASSWORD = "Test1234!$%Abc"
UA_CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0"
UA_FIREFOX = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/121.0"


@pytest.fixture(autouse=True)
def _bypass_login_redis(monkeypatch):
    monkeypatch.setattr("src.routes.auth._check_brute_force", AsyncMock())
    monkeypatch.setattr("src.routes.auth._clear_attempts", AsyncMock())
    monkeypatch.setattr("src.routes.auth._record_failed_attempt", AsyncMock())


class TestNewDeviceLoginNotification:
    async def _login(
            self,
            client: AsyncClient,
            email: str,
            user_agent: str = UA_CHROME,
    ):
        return await client.post(
            "/auth/login",
            data={"username": email, "password": LOGIN_PASSWORD},
            headers={"User-Agent": user_agent},
        )

    async def test_first_login_from_device_sends_email(
            self, client: AsyncClient, test_user
    ):
        with patch("src.routes.auth._render_and_send_email") as mock_send:
            response = await self._login(client, test_user.email)

        assert response.status_code == 200
        mock_send.assert_called_once()
        call_kwargs = mock_send.call_args.kwargs
        assert call_kwargs["to_email"] == test_user.email
        assert call_kwargs["template_name"] == "new_device_signin"
        assert call_kwargs["subject"] == "New sign-in to your PostLink account"
        assert call_kwargs["context"]["user_agent"] == UA_CHROME
        assert "UTC" in call_kwargs["context"]["sign_in_time"]

    async def test_repeat_login_same_user_agent_no_email(
            self, client: AsyncClient, test_user
    ):
        with patch("src.routes.auth._render_and_send_email") as mock_send:
            first = await self._login(client, test_user.email)
            assert first.status_code == 200
            mock_send.assert_called_once()

            mock_send.reset_mock()
            second = await self._login(client, test_user.email)
            assert second.status_code == 200
            mock_send.assert_not_called()

    async def test_new_user_agent_triggers_email_again(
            self, client: AsyncClient, test_user
    ):
        with patch("src.routes.auth._render_and_send_email") as mock_send:
            await self._login(client, test_user.email, UA_CHROME)
            mock_send.assert_called_once()

            mock_send.reset_mock()
            response = await self._login(client, test_user.email, UA_FIREFOX)

        assert response.status_code == 200
        mock_send.assert_called_once()
        assert mock_send.call_args.kwargs["context"]["user_agent"] == UA_FIREFOX

    async def test_failed_login_does_not_record_history(
            self, client: AsyncClient, test_user, db_session
    ):
        with patch("src.routes.auth._render_and_send_email") as mock_send:
            response = await client.post(
                "/auth/login",
                data={"username": test_user.email, "password": "WrongPassword1!"},
                headers={"User-Agent": UA_CHROME},
            )

        assert response.status_code == 400
        mock_send.assert_not_called()

        count = await db_session.scalar(select(func.count()).select_from(LoginHistory))
        assert count == 0

    async def test_login_succeeds_when_email_render_fails(
            self, client: AsyncClient, test_user
    ):
        with patch(
                "src.routes.auth._render_and_send_email",
                side_effect=RuntimeError("template error"),
        ):
            response = await self._login(client, test_user.email, "UA/EmailFail/1.0")

        assert response.status_code == 200

    async def test_login_history_recorded_on_each_successful_login(
            self, client: AsyncClient, test_user, db_session
    ):
        with patch("src.routes.auth._render_and_send_email"):
            await self._login(client, test_user.email, UA_CHROME)
            await self._login(client, test_user.email, UA_CHROME)

        count = await db_session.scalar(select(func.count()).select_from(LoginHistory))
        assert count == 2
