import pytest
from httpx import AsyncClient
from uuid import UUID

from src.auth.jwt import AuthService

pytestmark = pytest.mark.asyncio


def _auth_headers_for_user(user) -> dict[str, str]:
    token = AuthService.create_access_token({"sub": str(user.id)})
    return {
        "Authorization": f"Bearer {token}",
        "Cookie": f"access_token={token}",
    }


class TestPostRoutes:
    """Тесты для маршрутов постов (ТЗ стр.13-15)"""

    async def test_create_post_success(
            self,
            client: AsyncClient,
            auth_headers,
            test_post_data
    ):
        """Тест успешного создания поста"""
        response = await client.post("/posts", json=test_post_data, headers=auth_headers)

        assert response.status_code == 201
        data = response.json()
        assert data["title"] == test_post_data["title"]
        assert data["content"] == test_post_data["content"]
        assert UUID(data["id"])
        assert "author_username" in data
        assert data["comments_count"] == 0

    async def test_create_post_unauthorized(self, client: AsyncClient, test_post_data):
        """Тест создания поста без авторизации"""
        response = await client.post("/posts", json=test_post_data)

        assert response.status_code == 401

    async def test_create_post_short_title(self, client: AsyncClient, auth_headers):
        """Тест создания поста со слишком коротким заголовком (ТЗ стр.24-25)"""
        post_data = {
            "title": "Hi",  # меньше 3 символов
            "content": "Valid content " * 10
        }

        response = await client.post("/posts", json=post_data, headers=auth_headers)

        assert response.status_code == 422

    async def test_create_post_short_content(self, client: AsyncClient, auth_headers):
        """Тест создания поста со слишком коротким контентом (ТЗ стр.25)"""
        post_data = {
            "title": "Valid Title",
            "content": "Short"  # меньше 50 символов
        }

        response = await client.post("/posts", json=post_data, headers=auth_headers)

        assert response.status_code == 422

    async def test_create_post_strips_html_tags(self, client: AsyncClient, auth_headers):
        """HTML в content вырезается при сохранении — в БД только markdown/text."""
        post_data = {
            "title": "HTML strip test",
            "content": "<u>Hello</u> " + ("markdown-only content " * 4),
        }

        response = await client.post("/posts", json=post_data, headers=auth_headers)

        assert response.status_code == 201
        data = response.json()
        assert "<u>" not in data["content"]
        assert "Hello" in data["content"]
        assert "markdown-only content" in data["content"]

    async def test_create_post_rejects_short_content_after_html_strip(
        self,
        client: AsyncClient,
        auth_headers,
    ):
        """HTML-паддинг не обходит min_length: после strip контент < 50 → 422."""
        post_data = {
            "title": "HTML padding",
            "content": "<div>" + ("a" * 40) + "</div>",
        }

        response = await client.post("/posts", json=post_data, headers=auth_headers)

        assert response.status_code == 422

    async def test_create_post_rejects_html_in_title(self, client: AsyncClient, auth_headers):
        """
        ТЗ прямо запрещает символы < и > в заголовке — в отличие от content,
        для title это reject (422), а не тихая очистка.
        Регрессия: раньше title вообще не валидировался и сохранялся с
        сырыми HTML/script-тегами (issue "Поведение title и content не
        согласовано").
        """
        post_data = {
            "title": "<script>alert('xss')</script>",
            "content": "markdown-only content " * 4,
        }

        response = await client.post("/posts", json=post_data, headers=auth_headers)

        assert response.status_code == 422

    async def test_create_post_plain_title_accepted(self, client: AsyncClient, auth_headers):
        """Обычный заголовок без < и > по-прежнему проходит."""
        post_data = {
            "title": "Обычный заголовок без тегов",
            "content": "markdown-only content " * 4,
        }

        response = await client.post("/posts", json=post_data, headers=auth_headers)

        assert response.status_code == 201
        assert response.json()["title"] == post_data["title"]

    async def test_get_posts_list(self, client: AsyncClient, test_post):
        """Тест получения списка постов (ТЗ стр.13-14)"""
        response = await client.get("/posts")

        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, dict)
        assert "items" in data
        assert "total" in data
        assert isinstance(data["items"], list)
        if data["items"]:
            assert "preview" in data["items"][0]
            assert "comments_count" in data["items"][0]
            assert "likes_count" in data["items"][0]
            assert "is_liked" in data["items"][0]
            assert "author_username" in data["items"][0]
            assert "image_urls" in data["items"][0]

    async def test_get_posts_list_includes_image_urls(self, client: AsyncClient, db_session, test_user):
        """Список постов отдаёт image_urls для обложек в ленте."""
        from src.models.post import Post

        post = Post(
            title="Post with cover",
            content="Content " * 20,
            preview="Preview",
            author_id=test_user.id,
            image_urls=["http://example.com/cover.webp"],
            is_published=True,
        )
        db_session.add(post)
        await db_session.commit()

        response = await client.get("/posts")

        assert response.status_code == 200
        items = response.json()["items"]
        matched = [item for item in items if item["id"] == str(post.id)]
        assert matched
        assert matched[0]["image_urls"] == ["http://example.com/cover.webp"]

    async def test_get_post_by_id(self, client: AsyncClient, test_post):
        """Тест получения поста по ID (ТЗ стр.14)"""
        response = await client.get(f"/posts/{test_post.id}")

        assert response.status_code == 200
        data = response.json()
        assert data["id"] == str(test_post.id)
        assert data["title"] == test_post.title
        assert data["content"] == test_post.content
        assert "comments_count" in data

    async def test_get_post_not_found(self, client: AsyncClient):
        """Тест получения несуществующего поста"""
        fake_id = "00000000-0000-0000-0000-000000000000"
        response = await client.get(f"/posts/{fake_id}")

        assert response.status_code == 404

    async def test_update_post_success(
            self,
            client: AsyncClient,
            auth_headers,
            test_post
    ):
        """Тест успешного обновления поста (ТЗ стр.15)"""
        update_data = {
            "title": "Updated Title",
            "content": "Updated content " * 10
        }

        response = await client.put(
            f"/posts/{test_post.id}",
            json=update_data,
            headers=auth_headers
        )

        assert response.status_code == 200
        data = response.json()
        assert data["title"] == update_data["title"]
        assert data["content"] == update_data["content"]

    async def test_update_post_unauthorized(self, client: AsyncClient, test_post):
        """Тест обновления поста без авторизации"""
        update_data = {"title": "Updated Title"}

        response = await client.put(f"/posts/{test_post.id}", json=update_data)

        assert response.status_code == 401

    async def test_update_post_not_author(
            self,
            client: AsyncClient,
            test_post,
            test_user_data,
            db_session
    ):
        """Тест обновления чужого поста (должно быть запрещено)"""
        # Создаем другого пользователя напрямую в БД
        from src.schemas.user import UserCreate
        from src.crud.user import user_crud

        other_user_data = UserCreate(
            email="other@example.com",
            username="otheruser",
            password="Test1234!$%Abc",  # Используем разрешенные символы
            confirm_password="Test1234!$%Abc",
            privacy_policy=True
        )
        other_user = await user_crud.create(db_session, other_user_data)
        other_user.is_verified = True
        await db_session.commit()

        # Логинимся как другой пользователь
        login_data = {
            "username": "other@example.com",
            "password": "Test1234!$%Abc"
        }
        login_resp = await client.post("/auth/login", data=login_data)
        assert login_resp.status_code == 200

        other_headers = {
            "Cookie": f"access_token={login_resp.cookies.get('access_token')}",
            "Authorization": f"Bearer {login_resp.cookies.get('access_token')}"
        }

        # Пытаемся обновить пост первого пользователя
        update_data = {"title": "Hacked Title"}
        response = await client.put(
            f"/posts/{test_post.id}",
            json=update_data,
            headers=other_headers
        )

        # Должны получить 403 Forbidden
        assert response.status_code == 403

    async def test_delete_post_success(
            self,
            client: AsyncClient,
            auth_headers,
            test_post
    ):
        """Тест успешного удаления поста (ТЗ стр.15)"""
        response = await client.delete(f"/posts/{test_post.id}", headers=auth_headers)

        assert response.status_code == 204

        # Проверяем что пост действительно удален
        get_response = await client.get(f"/posts/{test_post.id}")
        assert get_response.status_code == 404

    async def test_delete_post_admin(
            self,
            client: AsyncClient,
            admin_headers,
            test_post
    ):
        """Тест удаления поста администратором (ТЗ стр.18)"""
        response = await client.delete(f"/posts/{test_post.id}", headers=admin_headers)

        assert response.status_code == 204

    async def test_get_posts_includes_likes_fields(self, client: AsyncClient, test_post):
        """GET /posts возвращает likes_count и is_liked"""
        response = await client.get("/posts")

        assert response.status_code == 200
        data = response.json()
        items = data["items"]
        assert len(items) >= 1
        post = next(item for item in items if item["id"] == str(test_post.id))
        assert post["likes_count"] == 0
        assert post["is_liked"] is False

    async def test_like_post_updates_feed(
            self,
            client: AsyncClient,
            auth_headers,
            test_post,
    ):
        """POST/DELETE like отражается в GET /posts для авторизованного"""
        like_response = await client.post(f"/posts/{test_post.id}/like", headers=auth_headers)
        assert like_response.status_code == 201

        feed_response = await client.get("/posts", headers=auth_headers)
        assert feed_response.status_code == 200
        post = next(item for item in feed_response.json()["items"] if item["id"] == str(test_post.id))
        assert post["likes_count"] == 1
        assert post["is_liked"] is True

        unlike_response = await client.delete(f"/posts/{test_post.id}/like", headers=auth_headers)
        assert unlike_response.status_code == 204

        feed_after = await client.get("/posts", headers=auth_headers)
        post_after = next(item for item in feed_after.json()["items"] if item["id"] == str(test_post.id))
        assert post_after["likes_count"] == 0
        assert post_after["is_liked"] is False

    async def test_like_post_updates_profile_and_saved(
            self,
            client: AsyncClient,
            test_user,
            test_post,
    ):
        """Лайк виден в GET /users/me/posts и GET /posts/saved"""
        auth_headers = _auth_headers_for_user(test_user)
        await client.post(f"/posts/{test_post.id}/like", headers=auth_headers)
        await client.post(f"/posts/{test_post.id}/saved", headers=auth_headers)

        profile_response = await client.get("/users/me/posts", headers=auth_headers)
        assert profile_response.status_code == 200
        profile_post = next(
            item for item in profile_response.json()["items"] if item["id"] == str(test_post.id)
        )
        assert profile_post["likes_count"] == 1
        assert profile_post["is_liked"] is True

        saved_response = await client.get("/posts/saved", headers=auth_headers)
        assert saved_response.status_code == 200
        saved_data = saved_response.json()
        assert "items" in saved_data
        assert "total" in saved_data
        saved_post = next(item for item in saved_data["items"] if item["id"] == str(test_post.id))
        assert saved_post["likes_count"] == 1
        assert saved_post["is_liked"] is True

    async def test_like_post_already_liked(
            self,
            client: AsyncClient,
            auth_headers,
            test_post,
    ):
        """Повторный like → 409"""
        first = await client.post(f"/posts/{test_post.id}/like", headers=auth_headers)
        assert first.status_code == 201

        second = await client.post(f"/posts/{test_post.id}/like", headers=auth_headers)
        assert second.status_code == 409
        assert second.json()["detail"] == "Post already liked"

    async def test_unlike_post_not_found(
            self,
            client: AsyncClient,
            auth_headers,
            test_post,
    ):
        """DELETE like без лайка → 404"""
        response = await client.delete(f"/posts/{test_post.id}/like", headers=auth_headers)
        assert response.status_code == 404
        assert response.json()["detail"] == "Like not found"