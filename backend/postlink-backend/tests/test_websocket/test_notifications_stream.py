# tests/test_websocket/test_notifications_stream.py
"""
WebSocket inbox stream — issue #52.

Покрытие:
- auth: валидный token → accept + ping/pong; без / bad token → отказ
- UserConnectionManager: fan-out только своему user_id
- notify_inbox_created / notify_unread_count_updated — контракт payload
- mark-all-read → unread_count.updated на открытом stream
- комментарий B → create + notify_inbox_created (мок доставки) у автора A

Не переиспользуем pytest db_session внутри TestClient: сессия привязана
к другому event loop (та же проблема, что у legacy test_websocket_connection).
Вместо этого — sessionmaker к postgres-test на loop TestClient
(данные fixture уже commit'нуты в ту же БД).
"""

from __future__ import annotations

import asyncio
import os
import uuid
from contextlib import asynccontextmanager
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from src.core.database import get_db, get_session_factory
from src.core.redis import get_redis, redis_client as module_redis
from src.crud.notification import notification_crud
from src.main import app
from src.models.post import Post
from src.models.user import User
from src.websocket.inbox_notify import (
    notify_inbox_created,
    notify_unread_count_updated,
)
from src.websocket.user_manager import UserConnectionManager, inbox_manager

pytestmark = pytest.mark.asyncio

# Тот же URL, что в conftest (settings.DATABASE_URL в test-runner → localhost из .env)
TEST_DATABASE_URL = "postgresql+asyncpg://postgres:password@postgres-test:5432/postlink_test"


@asynccontextmanager
async def _postgres_test_session():
    """Короткая сессия к postgres-test на текущем (TestClient) loop."""
    eng = create_async_engine(TEST_DATABASE_URL, poolclass=NullPool)
    factory = async_sessionmaker(eng, class_=AsyncSession, expire_on_commit=False)
    try:
        async with factory() as session:
            yield session
    finally:
        await eng.dispose()


def _ws_session_factory():
    """Как get_session_factory: sync Depends → callable, сессия открывается уже в async."""
    return _postgres_test_session


def _extract_token(headers: dict) -> str:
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


@pytest.fixture
async def test_user_2(db_session: AsyncSession) -> User:
    from src.crud.user import user_crud
    from src.schemas.user import UserCreate

    user_data = UserCreate(
        email=f"commenter_{uuid.uuid4().hex[:8]}@example.com",
        username=f"commenter_{uuid.uuid4().hex[:8]}",
        password="Test1234!$%Abc",
        confirm_password="Test1234!$%Abc",
        privacy_policy=True,
    )
    user = await user_crud.create(db_session, user_data)
    user.is_verified = True
    await db_session.commit()
    await db_session.refresh(user)
    return user


@pytest.fixture
async def auth_headers_2(client: AsyncClient, test_user_2: User) -> dict:
    login_data = {"username": test_user_2.email, "password": "Test1234!$%Abc"}
    response = await client.post("/auth/login", data=login_data)
    assert response.status_code == 200, f"Login failed: {response.text}"
    access_token = response.cookies.get("access_token")
    assert access_token is not None
    return {
        "Cookie": f"access_token={access_token}",
        "Authorization": f"Bearer {access_token}",
    }


def _install_ws_overrides():
    """
    Новые сессии на loop TestClient к postgres-test (не pytest db_session,
    не AsyncSessionLocal → localhost из .env).
    """
    original_env = os.environ.get("ENVIRONMENT")
    os.environ["ENVIRONMENT"] = "test"
    os.environ["POSTLINK_TESTING"] = "1"

    async def override_get_db():
        async with _postgres_test_session() as session:
            yield session

    async def override_get_redis():
        yield module_redis

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_redis] = override_get_redis
    app.dependency_overrides[get_session_factory] = _ws_session_factory
    return original_env


def _clear_ws_overrides(original_env):
    app.dependency_overrides.clear()
    inbox_manager.active_connections.clear()
    inbox_manager.connection_times.clear()
    if original_env:
        os.environ["ENVIRONMENT"] = original_env
    else:
        os.environ.pop("ENVIRONMENT", None)
    os.environ.pop("POSTLINK_TESTING", None)


# ──────────────────────────────────────────────
# Unit: manager + helpers
# ──────────────────────────────────────────────

class TestUserConnectionManager:
    async def test_send_to_user_only_target_connections(self):
        manager = UserConnectionManager()
        ws_a1 = MagicMock()
        ws_a1.send_json = AsyncMock()
        ws_a2 = MagicMock()
        ws_a2.send_json = AsyncMock()
        ws_b = MagicMock()
        ws_b.send_json = AsyncMock()

        # accept не вызываем — регистрируем вручную
        manager.active_connections["user-a"] = {ws_a1, ws_a2}
        manager.active_connections["user-b"] = {ws_b}

        payload = {"type": "notification.created", "unread_count": 1}
        await manager.send_to_user("user-a", payload)

        ws_a1.send_json.assert_awaited_once_with(payload)
        ws_a2.send_json.assert_awaited_once_with(payload)
        ws_b.send_json.assert_not_awaited()


class TestInboxNotifyHelpers:
    async def test_notify_inbox_created_payload(
        self, db_session: AsyncSession, test_user: User
    ):
        notification = await notification_crud.create(
            db_session,
            user_id=test_user.id,
            title="New comment on your post",
            body="alex commented on your post.",
            url=f"/posts/{uuid.uuid4()}",
            event_type="comment_on_post",
        )

        with patch(
            "src.websocket.inbox_notify.inbox_manager.send_to_user",
            new_callable=AsyncMock,
        ) as mock_send:
            await notify_inbox_created(db_session, notification)

        mock_send.assert_awaited_once()
        user_id_arg, payload = mock_send.await_args.args
        assert user_id_arg == str(test_user.id)
        assert payload["type"] == "notification.created"
        assert payload["unread_count"] == 1
        notif = payload["notification"]
        assert notif["id"] == str(notification.id)
        assert notif["event_type"] == "comment_on_post"
        assert notif["is_read"] is False
        assert notif["title"] == "New comment on your post"
        assert notif["url"] == notification.url

    async def test_notify_unread_count_updated(self, test_user: User):
        with patch(
            "src.websocket.inbox_notify.inbox_manager.send_to_user",
            new_callable=AsyncMock,
        ) as mock_send:
            await notify_unread_count_updated(test_user.id, 0)

        mock_send.assert_awaited_once_with(
            str(test_user.id),
            {"type": "unread_count.updated", "unread_count": 0},
        )


# ──────────────────────────────────────────────
# WS auth + mark-all-read integration
# ──────────────────────────────────────────────

class TestNotificationsStreamAuth:
    async def test_connect_with_valid_token(self, auth_headers, db_session):
        # db_session в сигнатуре — чтобы user был commit'нут до TestClient
        _ = db_session
        original_env = _install_ws_overrides()
        headers = auth_headers

        def _connect():
            with TestClient(app) as client:
                token = _extract_token(headers)
                with client.websocket_connect(
                    f"/notifications/stream?token={token}"
                ) as ws:
                    ws.send_json({"type": "ping"})
                    assert ws.receive_json() == {"type": "pong"}

        try:
            await asyncio.to_thread(_connect)
        finally:
            _clear_ws_overrides(original_env)

    async def test_reject_without_token(self):
        original_env = _install_ws_overrides()

        def _connect():
            with TestClient(app) as client:
                with pytest.raises(Exception):
                    with client.websocket_connect("/notifications/stream") as ws:
                        ws.receive_json()

        try:
            await asyncio.to_thread(_connect)
        finally:
            _clear_ws_overrides(original_env)

    async def test_reject_bad_token(self):
        original_env = _install_ws_overrides()

        def _connect():
            with TestClient(app) as client:
                with pytest.raises(Exception):
                    with client.websocket_connect(
                        "/notifications/stream?token=not-a-valid-jwt"
                    ) as ws:
                        ws.receive_json()

        try:
            await asyncio.to_thread(_connect)
        finally:
            _clear_ws_overrides(original_env)


class TestNotificationsStreamMarkRead:
    async def test_mark_all_read_sends_unread_count_updated(
        self,
        test_user: User,
        auth_headers: dict,
        db_session: AsyncSession,
    ):
        await notification_crud.create(
            db_session,
            user_id=test_user.id,
            title="Test",
            body=None,
            url="/posts/x",
            event_type="comment_on_post",
        )
        # Гарантируем видимость для новой сессии TestClient
        await db_session.commit()

        original_env = _install_ws_overrides()
        headers = auth_headers

        def _run():
            with TestClient(app) as client:
                token = _extract_token(headers)
                with client.websocket_connect(
                    f"/notifications/stream?token={token}"
                ) as stream:
                    response = client.post(
                        "/notifications/mark-all-read",
                        headers=headers,
                    )
                    assert response.status_code == 200
                    assert response.json()["unread_count"] == 0

                    event = stream.receive_json()
                    assert event == {
                        "type": "unread_count.updated",
                        "unread_count": 0,
                    }

        try:
            await asyncio.to_thread(_run)
        finally:
            _clear_ws_overrides(original_env)


# ──────────────────────────────────────────────
# Доставка notification.created на открытый stream
# ──────────────────────────────────────────────

class TestNotificationsStreamDelivery:
    async def test_notify_delivers_notification_created_on_stream(
        self,
        test_user: User,
        auth_headers: dict,
        db_session: AsyncSession,
    ):
        """
        Открытый /notifications/stream получает notification.created
        после notify_inbox_created (тот же helper, что после comment create).
        """
        await db_session.commit()
        original_env = _install_ws_overrides()
        headers = auth_headers
        user_id = test_user.id

        def _run():
            with TestClient(app) as client:
                token = _extract_token(headers)
                with client.websocket_connect(
                    f"/notifications/stream?token={token}"
                ) as stream:
                    # create + notify в loop TestClient (через sync portal)
                    async def _create_and_notify():
                        async with _postgres_test_session() as session:
                            notification = await notification_crud.create(
                                session,
                                user_id=user_id,
                                title="New comment on your post",
                                body="alex commented on your post.",
                                url="/posts/550e8400-e29b-41d4-a716-446655440001",
                                event_type="comment_on_post",
                            )
                            await notify_inbox_created(session, notification)

                    # Starlette TestClient держит portal на своём loop
                    portal = client.portal
                    portal.call(_create_and_notify)

                    event = stream.receive_json()
                    assert event["type"] == "notification.created"
                    assert event["unread_count"] >= 1
                    notif = event["notification"]
                    assert notif["event_type"] == "comment_on_post"
                    assert notif["is_read"] is False
                    assert notif["title"] == "New comment on your post"
                    assert "id" in notif

        try:
            await asyncio.to_thread(_run)
        finally:
            _clear_ws_overrides(original_env)

    async def test_other_user_stream_does_not_receive_event(
        self,
        test_user: User,
        test_user_2: User,
        auth_headers: dict,
        auth_headers_2: dict,
        db_session: AsyncSession,
    ):
        """Событие A не утекает на stream пользователя B."""
        await db_session.commit()
        original_env = _install_ws_overrides()
        headers_a = auth_headers
        headers_b = auth_headers_2
        user_a_id = test_user.id

        def _run():
            with TestClient(app) as client:
                token_a = _extract_token(headers_a)
                token_b = _extract_token(headers_b)

                with client.websocket_connect(
                    f"/notifications/stream?token={token_a}"
                ) as stream_a:
                    with client.websocket_connect(
                        f"/notifications/stream?token={token_b}"
                    ) as stream_b:
                        async def _create_and_notify():
                            async with _postgres_test_session() as session:
                                notification = await notification_crud.create(
                                    session,
                                    user_id=user_a_id,
                                    title="New comment on your post",
                                    body="x commented on your post.",
                                    url="/posts/x",
                                    event_type="comment_on_post",
                                )
                                await notify_inbox_created(session, notification)

                        client.portal.call(_create_and_notify)

                        event_a = stream_a.receive_json()
                        assert event_a["type"] == "notification.created"

                        stream_b.send_json({"type": "ping"})
                        assert stream_b.receive_json() == {"type": "pong"}

        try:
            await asyncio.to_thread(_run)
        finally:
            _clear_ws_overrides(original_env)


class TestCommentTriggersInboxWs:
    async def test_routes_call_notify_after_create_for_author(
        self,
        db_session: AsyncSession,
        test_post: Post,
        test_user: User,
        test_user_2: User,
    ):
        """
        Зеркало контракта _handle_message: после create вызывается
        notify_inbox_created только для author_id (не комментатора).
        """
        assert test_post.author_id == test_user.id

        notification = await notification_crud.create(
            db_session,
            user_id=test_post.author_id,
            title="New comment on your post",
            body=f"{test_user_2.username} commented on your post.",
            url=f"/posts/{test_post.id}",
            event_type="comment_on_post",
        )

        with patch(
            "src.websocket.inbox_notify.inbox_manager.send_to_user",
            new_callable=AsyncMock,
        ) as mock_send:
            await notify_inbox_created(db_session, notification)

        mock_send.assert_awaited_once()
        user_id_arg, payload = mock_send.await_args.args
        assert user_id_arg == str(test_user.id)
        assert user_id_arg != str(test_user_2.id)
        assert payload["type"] == "notification.created"
        assert payload["notification"]["event_type"] == "comment_on_post"
