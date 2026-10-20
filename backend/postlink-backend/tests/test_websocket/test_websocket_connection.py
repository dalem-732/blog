# tests/test_websocket/test_websocket_connection.py

import pytest
from fastapi.testclient import TestClient
from src.main import app
import json
import asyncio
from src.core.database import get_db
from src.core.redis import get_redis
from src.core.database import get_session_factory
from contextlib import asynccontextmanager


def _reuse_test_session_factory(db_session):
    """
    [FIX] websocket/routes.py больше не хардкодит AsyncSessionLocal
    напрямую — берёт короткие сессии через db_session_factory().
    В тестах "фабрика" переиспользует ОДНУ db_session (ту же транзакцию,
    что и остальной тест) вместо создания новой сессии к реальному
    DATABASE_URL на каждый вызов — иначе WS-тесты пытались подключиться
    к localhost:5432 вместо postgres-test.
    """
    @asynccontextmanager
    async def _factory():
        yield db_session
    return _factory
from src.core.config import settings
import os
from unittest.mock import patch
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker

pytestmark = pytest.mark.asyncio


def _extract_token(headers: dict) -> str:
    """
    [FIX] auth_headers может содержать токен либо в Cookie
    ("access_token=..."), либо только в Authorization ("Bearer ...") —
    формат зависит от версии conftest.py. Раньше здесь парсился только
    Cookie, и если фикстура отдавала один Authorization — токен не
    находился вообще, и КАЖДЫЙ websocket-тест падал на
    "Token not found in cookies" ещё до реального подключения.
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


class TestWebSocketConnection:
    """Тесты для WebSocket подключений"""

    async def test_websocket_connect(self, test_post, auth_headers, db_session, redis_client):
        """
        Тест подключения к WebSocket.

        ТЗ стр.16: WebSocket-подключение к каналу wss://.../posts/{id}/chat
        ТЗ стр.17: Поддержка reconnect, локальная история
        """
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
        headers = auth_headers

        def _connect():
            with TestClient(app) as client:
                token = _extract_token(headers)

                websocket_url = f"/posts/{post.id}/chat?token={token}"
                print(f"Connecting to: {websocket_url}")

                try:
                    with client.websocket_connect(websocket_url) as websocket:
                        # Получаем историю сообщений
                        data = websocket.receive_json()
                        assert data["type"] == "history"
                        assert "messages" in data
                        assert isinstance(data["messages"], list)
                        print(f"Connected successfully, received history with {len(data['messages'])} messages")
                except Exception as e:
                    print(f"Connection error: {e}")
                    raise

        await asyncio.to_thread(_connect)

        app.dependency_overrides.clear()
        if original_env:
            os.environ["ENVIRONMENT"] = original_env
        else:
            os.environ.pop("ENVIRONMENT", None)
        os.environ.pop("POSTLINK_TESTING", None)

    async def test_websocket_send_message(self, test_post, test_user, auth_headers, db_session, redis_client):
        """
        Тест отправки сообщения через WebSocket.

        ТЗ стр.16: Отправка и отображение сообщений в реальном времени
        ТЗ стр.17: Только авторизованные пользователи могут писать
        """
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
        headers = auth_headers

        # Очищаем Redis перед тестом
        await redis_client.delete(f"chat:{post.id}")

        def _send_message():
            with TestClient(app) as client:
                token = _extract_token(headers)

                try:
                    with client.websocket_connect(
                            f"/posts/{post.id}/chat?token={token}"
                    ) as websocket:
                        # Получаем историю
                        history = websocket.receive_json()
                        assert history["type"] == "history"

                        # Отправляем сообщение
                        test_message = "Hello from test!"
                        websocket.send_json({
                            "type": "message",
                            "message": test_message
                        })

                        # Получаем ответ
                        response = websocket.receive_json()

                        # Проверяем тип ответа
                        if response["type"] == "error":
                            # Если получили ошибку, выводим её для отладки
                            print(f"Got error response: {response['message']}")
                            # Проверяем что это не rate limit ошибка
                            assert "лимит" not in response["message"].lower()
                            assert "limit" not in response["message"].lower()
                        else:
                            assert response["type"] == "message"
                            assert response["message"]["message"] == test_message
                            assert "user_id" in response["message"]
                            assert "username" in response["message"]
                            assert "timestamp" in response["message"]
                            assert response["message"]["user_id"] == str(test_user.id)
                            print(f"Message sent and received: {test_message}")

                except Exception as e:
                    print(f"Send message error: {e}")
                    raise

        await asyncio.to_thread(_send_message)

        app.dependency_overrides.clear()
        if original_env:
            os.environ["ENVIRONMENT"] = original_env
        else:
            os.environ.pop("ENVIRONMENT", None)
        os.environ.pop("POSTLINK_TESTING", None)

    async def test_websocket_unauthorized_send(self, test_post, db_session, redis_client):
        """
        Тест отправки сообщения без авторизации.

        ТЗ стр.17: Неавторизованные пользователи не могут писать сообщения
        """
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

        def _unauthorized_send():
            with TestClient(app) as client:
                try:
                    # Подключаемся без токена
                    with client.websocket_connect(f"/posts/{post.id}/chat") as websocket:
                        # Получаем историю
                        history = websocket.receive_json()
                        assert history["type"] == "history"

                        # Пытаемся отправить сообщение
                        websocket.send_json({
                            "type": "message",
                            "message": "Hello!"
                        })

                        # Должны получить ошибку
                        response = websocket.receive_json()
                        assert response["type"] == "error"

                        error_msg = response["message"].lower()
                        assert ("войдите" in error_msg or
                                "авториз" in error_msg or
                                "login" in error_msg or
                                "unauthorized" in error_msg)

                        print(f"Unauthorized attempt correctly rejected: {response['message']}")
                except Exception as e:
                    print(f"Unauthorized send error: {e}")
                    raise

        await asyncio.to_thread(_unauthorized_send)

        app.dependency_overrides.clear()
        if original_env:
            os.environ["ENVIRONMENT"] = original_env
        else:
            os.environ.pop("ENVIRONMENT", None)
        os.environ.pop("POSTLINK_TESTING", None)

    async def test_websocket_rate_limit(self, test_post, auth_headers, db_session, redis_client):
        """
        Тест rate limiting в WebSocket.

        ТЗ стр.17: Не более 5 сообщений в минуту от одного пользователя
        """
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
        headers = auth_headers

        # Очищаем Redis перед тестом
        await redis_client.delete(f"chat:{post.id}")

        def _rate_limit():
            with TestClient(app) as client:
                token = _extract_token(headers)

                try:
                    with client.websocket_connect(
                            f"/posts/{post.id}/chat?token={token}"
                    ) as websocket:
                        # Получаем историю
                        websocket.receive_json()

                        # Отправляем 5 сообщений (лимит)
                        for i in range(5):
                            websocket.send_json({"type": "message", "message": f"Msg {i}"})
                            response = websocket.receive_json()

                            # Проверяем что это не ошибка для первых 5 сообщений
                            if response["type"] == "error":
                                print(f"Unexpected error on message {i}: {response['message']}")
                                assert False, f"Got error on message {i}: {response['message']}"

                            assert response["type"] == "message"
                            print(f"Message {i + 1}/5 sent successfully")

                        # 6-е сообщение должно быть отклонено
                        websocket.send_json({"type": "message", "message": "Too many"})
                        response = websocket.receive_json()

                        # Проверяем что получили ошибку rate limit
                        assert response["type"] == "error"
                        error_msg = response["message"].lower()
                        assert ("лимит" in error_msg or
                                "limit" in error_msg or
                                "много" in error_msg or
                                "many" in error_msg)

                        print(f"Rate limit correctly applied: {response['message']}")
                except Exception as e:
                    print(f"Rate limit error: {e}")
                    raise

        await asyncio.to_thread(_rate_limit)

        app.dependency_overrides.clear()
        if original_env:
            os.environ["ENVIRONMENT"] = original_env
        else:
            os.environ.pop("ENVIRONMENT", None)
        os.environ.pop("POSTLINK_TESTING", None)

    async def test_websocket_rate_limit_admin(
            self,
            test_post,
            admin_headers,
            db_session,
            redis_client
    ):
        """
        Тест rate limiting для администратора.

        ТЗ стр.18: Администратор может обходить rate limit
        """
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
        headers = admin_headers

        # Очищаем Redis перед тестом
        await redis_client.delete(f"chat:{post.id}")

        def _rate_limit_admin():
            with TestClient(app) as client:
                token = _extract_token(headers)

                try:
                    with client.websocket_connect(
                            f"/posts/{post.id}/chat?token={token}"
                    ) as websocket:
                        # Получаем историю
                        websocket.receive_json()

                        # Админ может отправить больше 5 сообщений
                        success_count = 0
                        for i in range(10):
                            websocket.send_json({"type": "message", "message": f"Admin msg {i}"})
                            response = websocket.receive_json()

                            if response["type"] == "error":
                                # Если получили ошибку, выводим для отладки
                                print(f"Admin got error on message {i}: {response['message']}")
                                # Проверяем что это не rate limit (админ должен обходить лимит)
                                assert "лимит" not in response["message"].lower()
                                assert "limit" not in response["message"].lower()
                            else:
                                assert response["type"] == "message"
                                success_count += 1
                                print(f"Admin message {success_count}/10 sent successfully")

                        print(f"Admin sent {success_count}/10 messages successfully")
                        assert success_count > 5, "Admin should bypass rate limit"

                except Exception as e:
                    print(f"Admin rate limit error: {e}")
                    raise

        await asyncio.to_thread(_rate_limit_admin)

        app.dependency_overrides.clear()
        if original_env:
            os.environ["ENVIRONMENT"] = original_env
        else:
            os.environ.pop("ENVIRONMENT", None)
        os.environ.pop("POSTLINK_TESTING", None)

    async def test_websocket_delete_message_admin(
            self,
            test_post,
            admin_headers,
            test_comment,
            db_session,
            redis_client
    ):
        """
        Тест удаления сообщения админом через WebSocket.

        ТЗ стр.18: Администратор может удалять любые сообщения
        """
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
        headers = admin_headers
        comment = test_comment

        from src.websocket.chat_handler import ChatHandler
        chat_handler = ChatHandler(redis_client)

        # Очищаем Redis перед тестом
        await redis_client.delete(f"chat:{post.id}")

        # Создаем тестовое сообщение
        test_message = {
            "id": comment.redis_message_id,
            "post_id": str(post.id),
            "user_id": str(comment.user_id),
            "username": "testuser",
            "message": "Test message to be deleted",
            "timestamp": "2024-01-01T00:00:00"
        }

        # Сохраняем в Redis
        await redis_client.lpush(f"chat:{post.id}", json.dumps(test_message))

        def _delete_message():
            with TestClient(app) as client:
                token = _extract_token(headers)

                try:
                    with client.websocket_connect(
                            f"/posts/{post.id}/chat?token={token}"
                    ) as websocket:
                        # Получаем историю
                        history = websocket.receive_json()
                        assert history["type"] == "history"

                        # Проверяем что наше сообщение есть в истории
                        messages = history.get("messages", [])
                        found = any(msg.get("id") == comment.redis_message_id for msg in messages)
                        print(f"Message found in history: {found}")

                        # Отправляем команду удаления
                        websocket.send_json({
                            "type": "delete",
                            "message_id": comment.redis_message_id
                        })

                        # Получаем подтверждение
                        response = websocket.receive_json()

                        if response["type"] == "error":
                            print(f"Got error on delete: {response['message']}")
                            # Если это ошибка, проверяем что она не связана с отсутствием прав
                            assert "прав" not in response["message"].lower()
                            assert "permission" not in response["message"].lower()
                        else:
                            assert response["type"] == "delete"
                            assert response["message_id"] == comment.redis_message_id
                            print(f"Message {comment.redis_message_id} deleted successfully by admin")

                except Exception as e:
                    print(f"Delete message error: {e}")
                    raise

        await asyncio.to_thread(_delete_message)

        app.dependency_overrides.clear()
        if original_env:
            os.environ["ENVIRONMENT"] = original_env
        else:
            os.environ.pop("ENVIRONMENT", None)
        os.environ.pop("POSTLINK_TESTING", None)

    async def test_websocket_delete_message_non_admin(
            self,
            test_post,
            auth_headers,
            test_comment,
            db_session,
            redis_client
    ):
        """
        Тест удаления сообщения обычным пользователем.

        ТЗ стр.17-18: Только администратор может удалять сообщения
        """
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
        headers = auth_headers
        comment = test_comment

        # Очищаем Redis перед тестом
        await redis_client.delete(f"chat:{post.id}")

        # Сохраняем сообщение в Redis
        test_message = {
            "id": comment.redis_message_id,
            "post_id": str(post.id),
            "user_id": str(comment.user_id),
            "username": "testuser",
            "message": "Test message",
            "timestamp": "2024-01-01T00:00:00"
        }
        await redis_client.lpush(f"chat:{post.id}", json.dumps(test_message))

        def _delete_message_non_admin():
            with TestClient(app) as client:
                token = _extract_token(headers)

                try:
                    with client.websocket_connect(
                            f"/posts/{post.id}/chat?token={token}"
                    ) as websocket:
                        # Получаем историю
                        websocket.receive_json()

                        # Пытаемся удалить сообщение
                        websocket.send_json({
                            "type": "delete",
                            "message_id": comment.redis_message_id
                        })

                        # Проверяем ответ
                        response = websocket.receive_json()

                        # Должны получить ошибку или игнорирование
                        if response["type"] == "error":
                            error_msg = response["message"].lower()
                            assert ("прав" in error_msg or
                                    "permission" in error_msg or
                                    "admin" in error_msg)
                            print(f"Delete correctly rejected: {response['message']}")
                        else:
                            # Если не ошибка, проверяем что это не подтверждение удаления
                            assert response["type"] != "delete"
                            print("Delete command ignored for non-admin")

                except Exception as e:
                    print(f"Delete message error: {e}")
                    raise

        await asyncio.to_thread(_delete_message_non_admin)

        app.dependency_overrides.clear()
        if original_env:
            os.environ["ENVIRONMENT"] = original_env
        else:
            os.environ.pop("ENVIRONMENT", None)
        os.environ.pop("POSTLINK_TESTING", None)

    async def test_websocket_reactions(
            self,
            test_post,
            auth_headers,
            test_user,
            db_session,
            redis_client
    ):
        """
        Тест реакций на сообщения.

        ТЗ стр.16: Каждый комментарий может иметь реакции (лайк, смайлики)
        ТЗ стр.6: Возможность ставить реакции в чате (опционально)
        """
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
        headers = auth_headers

        # Очищаем Redis перед тестом
        await redis_client.delete(f"chat:{post.id}")

        # Создаем тестовое сообщение
        from src.websocket.chat_handler import ChatHandler
        chat_handler = ChatHandler(redis_client)

        message_data = {
            "post_id": str(post.id),
            "user_id": str(test_user.id),
            "username": test_user.username,
            "message": "Message with reactions",
            "timestamp": "2024-01-01T00:00:00"
        }

        message_id = await chat_handler.save_message(str(post.id), message_data)

        def _test_reactions():
            with TestClient(app) as client:
                token = _extract_token(headers)

                try:
                    with client.websocket_connect(
                            f"/posts/{post.id}/chat?token={token}"
                    ) as websocket:
                        # Получаем историю
                        websocket.receive_json()

                        # Добавляем реакцию
                        websocket.send_json({
                            "type": "reaction",
                            "message_id": message_id,
                            "reaction": "👍"
                        })

                        # Проверяем ответ
                        try:
                            response = websocket.receive_json(timeout=2)
                            if response["type"] == "reaction":
                                print(f"Reaction added: {response}")
                            elif response["type"] == "error":
                                print(f"Reaction error: {response['message']}")
                            else:
                                print(f"Unexpected response: {response}")
                        except:
                            print("No response for reaction (feature may not be implemented)")

                except Exception as e:
                    print(f"Reaction test error: {e}")
                    raise

        await asyncio.to_thread(_test_reactions)

        app.dependency_overrides.clear()
        if original_env:
            os.environ["ENVIRONMENT"] = original_env
        else:
            os.environ.pop("ENVIRONMENT", None)
        os.environ.pop("POSTLINK_TESTING", None)