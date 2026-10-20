# tests/test_websocket/test_websocket_full.py
"""
Раньше этот файл был ручным smoke-скриптом: настоящие HTTP/WS-запросы на
localhost:8000, выполнялись прямо на уровне модуля через asyncio.run(...).
Из-за этого pytest падал уже на этапе сборки тестов (ConnectionError),
если рядом не поднят живой сервер — файл не использовал db_session/
redis_client фикстуры и не был изолирован от прочих тестов.

Переписан в обычные pytest-тесты по образцу test_websocket_connection.py:
TestClient + dependency_overrides на db_session/redis_client, без сетевых
походов наружу. Assert вместо print — раньше скрипт печатал ответ и не
проверял его на самом деле.
"""

import asyncio
import os

import pytest
from fastapi.testclient import TestClient

from src.core.database import get_db
from src.core.redis import get_redis
from src.main import app

pytestmark = pytest.mark.asyncio


def _extract_token(headers: dict) -> str:
    """
    auth_headers может содержать токен либо в Cookie ("access_token=..."),
    либо только в Authorization ("Bearer ...") — формат зависит от версии
    conftest.py. Проверяем оба варианта, чтобы не зависеть от этого.
    """
    cookie_header = headers.get("Cookie", "")
    if cookie_header:
        for item in cookie_header.split("; "):
            if "=" in item:
                key, value = item.split("=", 1)
                if key == "access_token":
                    return value

    auth_header = headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[len("Bearer "):]

    raise AssertionError("Token not found in Cookie or Authorization header")


class TestWebSocketValidationAndLimits:
    """
    ТЗ п.8.6: валидация текста сообщения (пусто / максимальная длина / XSS).
    ТЗ п.16-17: rate limit чата — не более 5 сообщений в минуту на пользователя.
    """

    @pytest.fixture(autouse=True)
    def _test_env(self):
        original_env = os.environ.get("ENVIRONMENT")
        os.environ["ENVIRONMENT"] = "test"
        os.environ["POSTLINK_TESTING"] = "1"
        yield
        if original_env:
            os.environ["ENVIRONMENT"] = original_env
        else:
            os.environ.pop("ENVIRONMENT", None)
        os.environ.pop("POSTLINK_TESTING", None)

    @pytest.fixture(autouse=True)
    def _override_deps(self, db_session, redis_client):
        from contextlib import asynccontextmanager
        from src.core.database import get_session_factory

        async def override_get_db():
            yield db_session

        async def override_get_redis():
            yield redis_client

        @asynccontextmanager
        async def _reuse_test_session():
            # [FIX] websocket/routes.py больше не хардкодит AsyncSessionLocal
            # напрямую — берёт короткие сессии через db_session_factory().
            # В тестах "фабрика" переиспользует ОДНУ db_session (ту же
            # транзакцию, что и остальной тест) вместо создания новой
            # сессии к реальному DATABASE_URL на каждый вызов.
            yield db_session

        app.dependency_overrides[get_db] = override_get_db
        app.dependency_overrides[get_redis] = override_get_redis
        app.dependency_overrides[get_session_factory] = lambda: _reuse_test_session
        yield
        app.dependency_overrides.clear()

    async def test_empty_message_rejected(self, test_post, auth_headers, redis_client):
        token = _extract_token(auth_headers)
        post_id = test_post.id

        def _run():
            with TestClient(app) as client:
                with client.websocket_connect(f"/posts/{post_id}/chat?token={token}") as ws:
                    ws.receive_json()  # history
                    ws.send_json({"type": "message", "message": "   "})
                    response = ws.receive_json()
                    assert response["type"] == "error"
                    assert "пуст" in response["message"].lower()

        await asyncio.to_thread(_run)

    async def test_message_over_max_length_rejected(self, test_post, auth_headers, redis_client):
        """chat_handler._MAX_LEN == 1000 (ТЗ п.8.6) — проверяем сообщение длиннее лимита."""
        token = _extract_token(auth_headers)
        post_id = test_post.id
        too_long = "a" * 1001

        def _run():
            with TestClient(app) as client:
                with client.websocket_connect(f"/posts/{post_id}/chat?token={token}") as ws:
                    ws.receive_json()  # history
                    ws.send_json({"type": "message", "message": too_long})
                    response = ws.receive_json()
                    assert response["type"] == "error"
                    assert "длинн" in response["message"].lower()

        await asyncio.to_thread(_run)

    async def test_xss_message_sanitized_not_rejected(self, test_post, auth_headers, redis_client):
        """
        XSS-полезная нагрузка не отклоняется, а экранируется (< > -> &lt; &gt;)
        и уходит в чат как обычное сообщение — см. chat_handler.validate_message.
        """
        token = _extract_token(auth_headers)
        post_id = test_post.id
        xss_payload = '<script>alert("xss")</script> Hello'

        def _run():
            with TestClient(app) as client:
                with client.websocket_connect(f"/posts/{post_id}/chat?token={token}") as ws:
                    ws.receive_json()  # history
                    ws.send_json({"type": "message", "message": xss_payload})
                    response = ws.receive_json()
                    assert response["type"] == "message"
                    sent_text = response["message"]["message"]
                    assert "<script>" not in sent_text
                    assert "&lt;script&gt;" in sent_text

        await asyncio.to_thread(_run)

    async def test_rate_limit_blocks_after_five_messages(self, test_post, test_user, auth_headers, redis_client):
        """Не более 5 сообщений в 60 секунд (chat_handler.check_rate_limit_redis)."""
        token = _extract_token(auth_headers)
        post_id = test_post.id

        await redis_client.delete(f"chat_rate:{test_user.id}")

        def _run():
            with TestClient(app) as client:
                with client.websocket_connect(f"/posts/{post_id}/chat?token={token}") as ws:
                    ws.receive_json()  # history

                    responses = []
                    for i in range(6):
                        ws.send_json({"type": "message", "message": f"Message {i}"})
                        responses.append(ws.receive_json())

                    # Первые 5 должны пройти, 6-е — упасть по лимиту
                    for response in responses[:5]:
                        assert response["type"] == "message"
                    assert responses[5]["type"] == "error"
                    assert "лимит" in responses[5]["message"].lower()

        await asyncio.to_thread(_run)
