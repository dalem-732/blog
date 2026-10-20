# tests/test_auth/test_cookie_only_auth.py
"""
[issue #54] Cookie-only авторизация для REST и WS.

Критерии приёмки, покрываемые здесь:
  1. GET /users/me только с валидной cookie access_token (без Authorization) → 200
  2. Без cookie и без Bearer → 401
  4. WS /posts/{id}/chat с cookie access → пользователь авторизован (может писать);
     без cookie → guest read-only
  6. Минимум один REST cookie-only и один WS cookie-only тест
"""
import os

import pytest
from httpx import AsyncClient
from fastapi.testclient import TestClient
from contextlib import asynccontextmanager

from src.main import app
from src.core.database import get_db, get_session_factory
from src.core.redis import get_redis

pytestmark = pytest.mark.asyncio


def _cookie_only_token(auth_headers: dict) -> str:
    """Достаёт access_token из Cookie-заголовка фикстуры auth_headers."""
    cookie_header = auth_headers.get("Cookie", "")
    for item in cookie_header.split("; "):
        if "=" in item:
            key, value = item.split("=", 1)
            if key == "access_token":
                return value
    raise AssertionError("access_token отсутствует в auth_headers['Cookie']")


def _reuse_test_session_factory(db_session):
    """См. tests/test_websocket/test_websocket_connection.py — та же причина:
    WS берёт короткие сессии через db_session_factory(), в тестах эта
    фабрика должна отдавать ту же db_session, что и остальной тест."""
    @asynccontextmanager
    async def _factory():
        yield db_session
    return _factory


class TestRestCookieOnly:
    """REST: GET /users/me строго через cookie, без Authorization."""

    async def test_users_me_cookie_only_success(self, client: AsyncClient, auth_headers, test_user):
        """[Критерий 1] Валидная cookie access_token, БЕЗ Authorization → 200."""
        token = _cookie_only_token(auth_headers)

        response = await client.get(
            "/users/me",
            cookies={"access_token": token},
            # headers намеренно НЕ передаём — Authorization отсутствует
        )

        assert response.status_code == 200
        data = response.json()
        assert data["email"] == test_user.email

    async def test_users_me_no_cookie_no_bearer_401(self, client: AsyncClient):
        """[Критерий 2] Без cookie и без Bearer → 401."""
        response = await client.get("/users/me")
        assert response.status_code == 401

    async def test_users_me_bearer_still_works(self, client: AsyncClient, auth_headers, test_user):
        """[Критерий 6] Bearer fallback не сломан на переходный период."""
        response = await client.get(
            "/users/me",
            headers={"Authorization": auth_headers["Authorization"]},
        )
        assert response.status_code == 200
        assert response.json()["email"] == test_user.email


class TestWebSocketCookieOnly:
    """WS: /posts/{post_id}/chat строго через cookie, без ?token= в query."""

    async def test_ws_chat_cookie_only_can_write(
        self, test_post, auth_headers, db_session, redis_client
    ):
        """[Критерий 4] Cookie access → пользователь авторизован, может писать,
        БЕЗ ?token= в URL вообще."""
        original_env = os.environ.get("ENVIRONMENT")
        os.environ["ENVIRONMENT"] = "test"
        os.environ["POSTLINK_TESTING"] = "1"

        async def override_get_db():
            yield db_session

        async def override_get_redis():
            yield redis_client

        app.dependency_overrides[get_db] = override_get_db
        app.dependency_overrides[get_redis] = override_get_redis
        app.dependency_overrides[get_session_factory] = lambda: _reuse_test_session_factory(db_session)

        post = test_post
        token = _cookie_only_token(auth_headers)

        await redis_client.delete(f"chat:{post.id}")

        try:
            with TestClient(app) as ws_client:
                ws_client.cookies.set("access_token", token)

                # Важно: URL БЕЗ ?token= — только cookie
                with ws_client.websocket_connect(f"/posts/{post.id}/chat") as websocket:
                    history = websocket.receive_json()
                    assert history["type"] == "history"

                    websocket.send_json({"type": "message", "message": "cookie-only hello"})
                    response = websocket.receive_json()

                    assert response["type"] == "message", (
                        f"Ожидалось успешное сообщение, получили: {response}"
                    )
                    assert response["message"]["message"] == "cookie-only hello"
        finally:
            app.dependency_overrides.clear()
            if original_env is not None:
                os.environ["ENVIRONMENT"] = original_env

    async def test_ws_chat_no_cookie_no_token_is_guest_readonly(
        self, test_post, db_session, redis_client
    ):
        """Без cookie и без ?token= — гость, read-only (попытка записи отклоняется)."""
        os.environ["ENVIRONMENT"] = "test"
        os.environ["POSTLINK_TESTING"] = "1"

        async def override_get_db():
            yield db_session

        async def override_get_redis():
            yield redis_client

        app.dependency_overrides[get_db] = override_get_db
        app.dependency_overrides[get_redis] = override_get_redis
        app.dependency_overrides[get_session_factory] = lambda: _reuse_test_session_factory(db_session)

        post = test_post
        await redis_client.delete(f"chat:{post.id}")

        try:
            with TestClient(app) as ws_client:
                with ws_client.websocket_connect(f"/posts/{post.id}/chat") as websocket:
                    history = websocket.receive_json()
                    assert history["type"] == "history"

                    websocket.send_json({"type": "message", "message": "guest attempt"})
                    response = websocket.receive_json()

                    assert response["type"] == "error"
                    assert "войдите в аккаунт" in response["message"].lower()
        finally:
            app.dependency_overrides.clear()
