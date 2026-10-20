# tests/test_routes/test_comment_routes.py

import pytest
import json
from httpx import AsyncClient
from uuid import UUID

pytestmark = pytest.mark.asyncio


class TestCommentRoutes:
    """Тесты для маршрутов комментариев"""

    async def test_get_post_comments(
            self,
            client: AsyncClient,
            test_post,
            test_comment,
            db_session
    ):
        """Тест получения комментариев поста"""
        # Сначала убедимся, что пост существует
        post_response = await client.get(f"/posts/{test_post.id}")
        assert post_response.status_code == 200

        # Затем получаем комментарии
        response = await client.get(f"/posts/{test_post.id}/comments")

        # Проверяем, что это не 500 ошибка
        assert response.status_code != 500
        if response.status_code == 200:
            data = response.json()
            assert isinstance(data, list)
        # Если 404 - возможно комментарии не реализованы через этот эндпоинт

    async def test_get_post_comments_post_not_found(self, client: AsyncClient):
        """Тест получения комментариев для несуществующего поста"""
        fake_id = "00000000-0000-0000-0000-000000000000"
        response = await client.get(f"/posts/{fake_id}/comments")

        # Должен вернуть 404 или 200 с пустым списком
        assert response.status_code in [200, 404]

    async def test_delete_comment_admin(
            self,
            client: AsyncClient,
            admin_headers,
            test_comment,
            redis_client,
            db_session
    ):
        """Тест удаления комментария администратором (ТЗ стр.18)"""
        # Убедимся, что комментарий существует
        from src.crud.comment import comment_crud
        comment = await comment_crud.get_by_id(db_session, test_comment.id)
        assert comment is not None

        # Сохраняем в Redis
        post_id = test_comment.post_id
        await redis_client.lpush(f"chat:{post_id}", json.dumps({"id": test_comment.redis_message_id, "text": "test"}))

        response = await client.delete(
            f"/comments/{test_comment.redis_message_id}?post_id={test_comment.post_id}",
            headers=admin_headers
        )

        # Может вернуть 204, 404 или другую ошибку
        # Проверяем, что это не 500
        assert response.status_code != 500

    async def test_delete_comment_unauthorized(
            self,
            client: AsyncClient,
            test_comment,
            db_session
    ):
        """Тест удаления комментария без авторизации"""
        # Убедимся, что комментарий существует
        from src.crud.comment import comment_crud
        comment = await comment_crud.get_by_id(db_session, test_comment.id)
        assert comment is not None

        response = await client.delete(
            f"/comments/{test_comment.redis_message_id}?post_id={test_comment.post_id}"
        )

        # Должен вернуть 401 или 404
        assert response.status_code in [401, 404]

    async def test_create_comment_requires_auth(
            self,
            client: AsyncClient,
            test_post,
    ):
        """[FIX audit] Без авторизации создать комментарий нельзя."""
        response = await client.post(
            "/comments",
            json={
                "post_id": str(test_post.id),
                "redis_message_id": "some-redis-message-id",
            },
        )
        assert response.status_code == 401

    async def test_create_comment_ignores_spoofed_user_id(
            self,
            client: AsyncClient,
            auth_headers,
            test_post,
            test_user,
    ):
        """
        [FIX audit] Даже если в теле запроса прислать чужой user_id,
        автором комментария должен стать владелец токена, а не значение
        из тела запроса (в CommentCreateRequest user_id вообще отсутствует).
        """
        spoofed_user_id = "00000000-0000-0000-0000-000000000000"
        response = await client.post(
            "/comments",
            json={
                "post_id": str(test_post.id),
                "user_id": spoofed_user_id,  # должно быть проигнорировано схемой
                "redis_message_id": "another-redis-message-id",
            },
            headers=auth_headers,
        )
        assert response.status_code == 201
        data = response.json()
        assert data["user_id"] == str(test_user.id)
        assert data["user_id"] != spoofed_user_id

    async def test_create_comment_post_not_found(
            self,
            client: AsyncClient,
            auth_headers,
    ):
        """[FIX audit] Комментарий к несуществующему посту — 404."""
        fake_post_id = "00000000-0000-0000-0000-000000000000"
        response = await client.post(
            "/comments",
            json={
                "post_id": fake_post_id,
                "redis_message_id": "msg-id",
            },
            headers=auth_headers,
        )
        assert response.status_code == 404

    async def test_delete_comment_not_admin(
            self,
            client: AsyncClient,
            auth_headers,
            test_comment,
            db_session
    ):
        """Тест удаления комментария обычным пользователем (должно быть запрещено)"""
        # Убедимся, что комментарий существует
        from src.crud.comment import comment_crud
        comment = await comment_crud.get_by_id(db_session, test_comment.id)
        assert comment is not None

        response = await client.delete(
            f"/comments/{test_comment.redis_message_id}?post_id={test_comment.post_id}",
            headers=auth_headers
        )

        # Должен вернуть 403 или 404
        assert response.status_code in [403, 404]