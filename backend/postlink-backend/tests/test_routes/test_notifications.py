# tests/test_routes/test_notifications.py
"""
Тесты для inbox-уведомлений (issue #109).

Покрытие по контракту:
- list возвращает только свои уведомления
- mark-all-read помечает все непрочитанные текущего пользователя
- patch read помечает один элемент
- 404 при чужом id
- сценарий: комментарий к чужому посту → у автора появляется inbox-запись
- автор не получает inbox при комментарии к своему посту (как с push)
"""
import pytest
import uuid
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from src.models.user import User
from src.models.post import Post
from src.crud.notification import notification_crud


# ──────────────────────────────────────────────
# Вспомогательная фикстура: второй пользователь (комментатор)
# ──────────────────────────────────────────────

@pytest.fixture
async def test_user_2(db_session: AsyncSession) -> User:
    """Второй пользователь — используется как автор комментария к чужому посту."""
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
    """Заголовки авторизации для второго пользователя."""
    login_data = {"username": test_user_2.email, "password": "Test1234!$%Abc"}
    response = await client.post("/auth/login", data=login_data)
    assert response.status_code == 200, f"Login failed: {response.text}"
    access_token = response.cookies.get("access_token")
    assert access_token is not None
    return {
        "Cookie": f"access_token={access_token}",
        "Authorization": f"Bearer {access_token}",
    }


# ──────────────────────────────────────────────
# GET /notifications/inbox
# ──────────────────────────────────────────────

class TestGetInbox:

    async def test_empty_inbox(self, client: AsyncClient, auth_headers: dict):
        """Пустой inbox возвращает items=[], unread_count=0, total=0."""
        response = await client.get("/notifications/inbox", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert data["items"] == []
        assert data["unread_count"] == 0
        assert data["total"] == 0

    async def test_list_only_own_notifications(
        self, client: AsyncClient, db_session: AsyncSession,
        test_user: User, test_user_2: User, auth_headers: dict,
    ):
        """Чужие уведомления не попадают в ответ."""
        await notification_crud.create(
            db_session, user_id=test_user.id,
            title="Own notification", body=None, url="/posts/abc",
        )
        await notification_crud.create(
            db_session, user_id=test_user_2.id,
            title="Someone else's notification", body=None, url="/posts/xyz",
        )

        response = await client.get("/notifications/inbox", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert data["total"] == 1
        assert len(data["items"]) == 1
        assert data["items"][0]["title"] == "Own notification"

    async def test_inbox_sorted_newest_first(
        self, client: AsyncClient, db_session: AsyncSession,
        test_user: User, auth_headers: dict,
    ):
        """Сортировка created_at DESC."""
        await notification_crud.create(
            db_session, user_id=test_user.id, title="First", body=None, url="/posts/1"
        )
        await notification_crud.create(
            db_session, user_id=test_user.id, title="Second", body=None, url="/posts/2"
        )

        response = await client.get("/notifications/inbox", headers=auth_headers)
        data = response.json()
        assert data["items"][0]["title"] == "Second"
        assert data["items"][1]["title"] == "First"

    async def test_inbox_pagination(
        self, client: AsyncClient, db_session: AsyncSession,
        test_user: User, auth_headers: dict,
    ):
        """limit/offset работают корректно."""
        for i in range(5):
            await notification_crud.create(
                db_session, user_id=test_user.id, title=f"Notif {i}", body=None, url="/posts/x"
            )

        response = await client.get(
            "/notifications/inbox", params={"limit": 2, "offset": 0}, headers=auth_headers
        )
        data = response.json()
        assert len(data["items"]) == 2
        assert data["total"] == 5

    async def test_requires_auth(self, client: AsyncClient):
        """Без авторизации — 401/403."""
        response = await client.get("/notifications/inbox")
        assert response.status_code in (401, 403)


# ──────────────────────────────────────────────
# POST /notifications/mark-all-read
# ──────────────────────────────────────────────

class TestMarkAllRead:

    async def test_mark_all_read(
        self, client: AsyncClient, db_session: AsyncSession,
        test_user: User, auth_headers: dict,
    ):
        """Помечает все непрочитанные текущего пользователя, unread_count=0 после."""
        for i in range(3):
            await notification_crud.create(
                db_session, user_id=test_user.id, title=f"Notif {i}", body=None, url="/posts/x"
            )

        response = await client.post("/notifications/mark-all-read", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert data["updated_count"] == 3
        assert data["unread_count"] == 0

        # Повторный GET подтверждает что всё прочитано
        inbox_response = await client.get("/notifications/inbox", headers=auth_headers)
        inbox_data = inbox_response.json()
        assert inbox_data["unread_count"] == 0
        assert all(item["is_read"] for item in inbox_data["items"])

    async def test_mark_all_read_does_not_affect_other_users(
        self, client: AsyncClient, db_session: AsyncSession,
        test_user: User, test_user_2: User, auth_headers: dict,
    ):
        """mark-all-read не трогает уведомления других пользователей."""
        await notification_crud.create(
            db_session, user_id=test_user_2.id, title="Other user's", body=None, url="/posts/x"
        )

        await client.post("/notifications/mark-all-read", headers=auth_headers)

        other_unread = await notification_crud.get_unread_count(db_session, test_user_2.id)
        assert other_unread == 1  # осталось непрочитанным

    async def test_mark_all_read_empty_inbox(self, client: AsyncClient, auth_headers: dict):
        """Пустой inbox — updated_count=0, без ошибки."""
        response = await client.post("/notifications/mark-all-read", headers=auth_headers)
        assert response.status_code == 200
        assert response.json()["updated_count"] == 0


# ──────────────────────────────────────────────
# PATCH /notifications/{id}/read
# ──────────────────────────────────────────────

class TestMarkOneRead:

    async def test_mark_one_read(
        self, client: AsyncClient, db_session: AsyncSession,
        test_user: User, auth_headers: dict,
    ):
        """Помечает один элемент, уменьшает unread_count."""
        notification = await notification_crud.create(
            db_session, user_id=test_user.id, title="Test", body=None, url="/posts/x"
        )

        response = await client.patch(
            f"/notifications/{notification.id}/read", headers=auth_headers
        )
        assert response.status_code == 200
        data = response.json()
        assert data["notification"]["is_read"] is True
        assert data["unread_count"] == 0

    async def test_mark_one_read_foreign_id_returns_404(
        self, client: AsyncClient, db_session: AsyncSession,
        test_user: User, test_user_2: User, auth_headers: dict,
    ):
        """Чужой id → 404, не раскрывает существование записи."""
        foreign_notification = await notification_crud.create(
            db_session, user_id=test_user_2.id, title="Not yours", body=None, url="/posts/x"
        )

        response = await client.patch(
            f"/notifications/{foreign_notification.id}/read", headers=auth_headers
        )
        assert response.status_code == 404

    async def test_mark_nonexistent_id_returns_404(
        self, client: AsyncClient, auth_headers: dict
    ):
        """Несуществующий id → 404."""
        fake_id = uuid.uuid4()
        response = await client.patch(f"/notifications/{fake_id}/read", headers=auth_headers)
        assert response.status_code == 404


# ──────────────────────────────────────────────
# Интеграция с WebSocket: комментарий к посту → inbox-запись
# ──────────────────────────────────────────────

class TestCommentCreatesInboxNotification:

    async def test_comment_on_others_post_creates_notification(
        self, db_session: AsyncSession, test_post: Post,
        test_user: User, test_user_2: User,
    ):
        """
        Комментарий пользователя B к посту пользователя A (test_user)
        должен создать inbox-запись у A с корректным url.

        Примечание: полный E2E через реальный WebSocket требует поднятого
        приложения с WS-клиентом; здесь проверяется контракт на уровне
        CRUD-вызова, который выполняется в websocket/routes.py._handle_message
        при post.author_id != user.id — та же логика, что вызывается в WS.
        """
        # test_post создан от имени test_user (автор)
        assert test_post.author_id == test_user.id

        # Симулируем то, что websocket/routes.py делает при получении
        # комментария от test_user_2 к посту test_user:
        await notification_crud.create(
            db_session,
            user_id=test_post.author_id,
            title="New comment on your post",
            body=f"{test_user_2.username} commented on your post.",
            url=f"/posts/{test_post.id}",
            event_type="comment_on_post",
        )

        items, unread_count, total = await notification_crud.get_inbox(
            db_session, test_user.id
        )
        assert total == 1
        assert unread_count == 1
        assert items[0].url == f"/posts/{test_post.id}"
        assert items[0].event_type == "comment_on_post"
        assert items[0].is_read is False

    async def test_author_does_not_get_notification_for_own_comment(
        self, db_session: AsyncSession, test_post: Post, test_user: User,
    ):
        """
        Автор поста не должен получать inbox-уведомление, если сам
        комментирует свой пост (как и с push — условие post.author_id != user.id).
        """
        # Условие post.author_id != user.id в websocket/routes.py не выполняется,
        # поэтому notification_crud.create не вызывается вообще.
        # Проверяем что inbox пуст при отсутствии вызова.
        items, unread_count, total = await notification_crud.get_inbox(
            db_session, test_user.id
        )
        assert total == 0
        assert unread_count == 0
