# tests/test_routes/test_og_preview.py
"""
Тесты для issue "OG preview и безопасный публичный доступ к посту".

Покрытие по критериям приёмки:
- Гость по GET /posts/{published_id} получает JSON опубликованного поста.
- Гость по GET /posts/{draft_id} получает 404.
- Автор/админ видят свой draft через GET /posts/{id}.
- GET /share/posts/{published_id} возвращает HTML с полным набором meta.
- Пост без image_urls → og:image = логотип.
- GET /share/posts/{draft_id} → 404, без утечки title/preview в HTML.
"""
import pytest
import uuid
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from src.models.user import User
from src.models.post import Post
from src.crud.post import post_crud
from src.schemas.post import PostCreate, PostUpdate


# ──────────────────────────────────────────────
# Вспомогательные фикстуры: draft-пост и второй пользователь
# ──────────────────────────────────────────────

@pytest.fixture
async def draft_post(db_session: AsyncSession, test_user: User) -> Post:
    """Неопубликованный пост (черновик) от имени test_user."""
    post_data = PostCreate(
        title=f"Draft Post {uuid.uuid4().hex[:8]}",
        content="This is a draft post content, not published yet. " * 5,
        is_published=False,
    )
    return await post_crud.create(db_session, post_data, test_user.id)


@pytest.fixture
async def post_with_image(db_session: AsyncSession, test_user: User) -> Post:
    """Опубликованный пост с картинкой — для проверки og:image."""
    post_data = PostCreate(
        title=f"Post With Image {uuid.uuid4().hex[:8]}",
        content="This post has an image attached to it for OG preview. " * 5,
        image_urls=["https://minio.example.com/postlink/posts/test-image.webp"],
    )
    return await post_crud.create(db_session, post_data, test_user.id)


@pytest.fixture
async def other_user(db_session: AsyncSession) -> User:
    """Пользователь, не являющийся автором draft_post — для проверки 404 на чужой черновик."""
    from src.crud.user import user_crud
    from src.schemas.user import UserCreate

    user_data = UserCreate(
        email=f"stranger_{uuid.uuid4().hex[:8]}@example.com",
        username=f"stranger_{uuid.uuid4().hex[:8]}",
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
async def other_user_headers(client: AsyncClient, other_user: User) -> dict:
    login_data = {"username": other_user.email, "password": "Test1234!$%Abc"}
    response = await client.post("/auth/login", data=login_data)
    assert response.status_code == 200
    access_token = response.cookies.get("access_token")
    return {
        "Cookie": f"access_token={access_token}",
        "Authorization": f"Bearer {access_token}",
    }


# ──────────────────────────────────────────────
# GET /posts/{post_id} — published-only для гостя
# ──────────────────────────────────────────────

class TestGetPostPublishedOnly:

    async def test_guest_gets_published_post(self, client: AsyncClient, test_post: Post):
        """Гость по опубликованному посту получает JSON, как раньше — регрессии нет."""
        response = await client.get(f"/posts/{test_post.id}")
        assert response.status_code == 200
        data = response.json()
        assert data["id"] == str(test_post.id)
        assert data["is_published"] is True

    async def test_guest_gets_404_on_draft(self, client: AsyncClient, draft_post: Post):
        """Гость по черновику получает 404 — не может открыть по прямой ссылке."""
        response = await client.get(f"/posts/{draft_post.id}")
        assert response.status_code == 404

    async def test_guest_gets_404_on_nonexistent_post(self, client: AsyncClient):
        """Несуществующий id → 404, как и раньше."""
        fake_id = uuid.uuid4()
        response = await client.get(f"/posts/{fake_id}")
        assert response.status_code == 404

    async def test_author_can_see_own_draft(
        self, client: AsyncClient, draft_post: Post, auth_headers: dict
    ):
        """Автор черновика видит его через GET /posts/{id}."""
        response = await client.get(f"/posts/{draft_post.id}", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert data["id"] == str(draft_post.id)
        assert data["is_published"] is False

    async def test_admin_can_see_others_draft(
        self, client: AsyncClient, draft_post: Post, admin_headers: dict
    ):
        """Админ видит чужой черновик."""
        response = await client.get(f"/posts/{draft_post.id}", headers=admin_headers)
        assert response.status_code == 200
        data = response.json()
        assert data["id"] == str(draft_post.id)

    async def test_other_authenticated_user_gets_404_on_foreign_draft(
        self, client: AsyncClient, draft_post: Post, other_user_headers: dict
    ):
        """
        Авторизованный пользователь, не являющийся автором и не админ,
        получает 404 на чужой черновик — как и гость, не 403.
        """
        response = await client.get(f"/posts/{draft_post.id}", headers=other_user_headers)
        assert response.status_code == 404


# ──────────────────────────────────────────────
# GET /share/posts/{post_id} — OG preview
# ──────────────────────────────────────────────

class TestOgPreview:

    async def test_published_post_returns_html_with_og_meta(
        self, client: AsyncClient, test_post: Post
    ):
        """Опубликованный пост → 200, HTML с корректными og:* meta."""
        response = await client.get(f"/share/posts/{test_post.id}")
        assert response.status_code == 200
        assert response.headers["content-type"].startswith("text/html")

        body = response.text
        assert 'property="og:title"' in body
        assert 'property="og:description"' in body
        assert 'property="og:url"' in body
        assert 'property="og:image"' in body
        assert 'property="og:type" content="article"' in body
        assert 'name="twitter:card"' in body
        assert test_post.title in body

    async def test_og_url_is_frontend_canonical_not_backend(
        self, client: AsyncClient, test_post: Post
    ):
        """og:url ведёт на {FRONTEND_URL}/posts/{id}, не на бэкенд-путь /share/posts/{id}."""
        from src.core.config import settings

        response = await client.get(f"/share/posts/{test_post.id}")
        body = response.text
        expected_canonical = f"{settings.FRONTEND_URL.rstrip('/')}/posts/{test_post.id}"
        assert expected_canonical in body
        assert f"/share/posts/{test_post.id}" not in body

    async def test_post_without_image_uses_logo_fallback(
        self, client: AsyncClient, test_post: Post
    ):
        """Пост без image_urls → og:image указывает на логотип сайта."""
        from src.core.config import settings

        response = await client.get(f"/share/posts/{test_post.id}")
        body = response.text
        assert "Logo_Icon.svg" in body
        assert 'name="twitter:card" content="summary"' in body

    async def test_post_with_image_uses_post_image(
        self, client: AsyncClient, post_with_image: Post
    ):
        """Пост с image_urls → og:image = первая картинка поста, twitter:card = summary_large_image."""
        response = await client.get(f"/share/posts/{post_with_image.id}")
        body = response.text
        assert post_with_image.image_urls[0] in body
        assert 'name="twitter:card" content="summary_large_image"' in body
        assert "Logo_Icon.svg" not in body

    async def test_draft_returns_404_without_leaking_content(
        self, client: AsyncClient, draft_post: Post
    ):
        """
        Draft → 404 на /share/posts/{id}, и в теле НЕ должно быть title/preview
        черновика — иначе краулер соцсети всё равно проиндексирует приватный контент.
        """
        response = await client.get(f"/share/posts/{draft_post.id}")
        assert response.status_code == 404
        assert draft_post.title not in response.text

    async def test_nonexistent_post_returns_404(self, client: AsyncClient):
        """Несуществующий id → 404."""
        fake_id = uuid.uuid4()
        response = await client.get(f"/share/posts/{fake_id}")
        assert response.status_code == 404

    async def test_share_endpoint_is_public_no_auth_required(
        self, client: AsyncClient, test_post: Post
    ):
        """/share/posts/{id} доступен без авторизации — краулеры не шлют cookie/токен."""
        response = await client.get(f"/share/posts/{test_post.id}")
        assert response.status_code == 200

    async def test_html_escapes_special_characters_in_title(
        self, client: AsyncClient, db_session: AsyncSession, test_user: User
    ):
        """
        Заголовок с потенциально опасными символами (< > " &) должен быть
        экранирован в HTML — проверка что autoescape Jinja2 реально работает.

        [FIX] Через PostCreate (Pydantic) такой title создать больше нельзя —
        validate_post_title (issue "Поведение title и content не согласовано")
        отклоняет < и > на уровне схемы. Но это defense-in-depth тест: он
        проверяет, что build_og_html экранирует HTML независимо от того,
        мог ли такой title попасть в БД через обычный API — например, через
        прямую правку в БД, миграцию или будущий баг в другом месте. Поэтому
        создаём Post напрямую через ORM-модель, в обход Pydantic-схемы.
        """
        post = Post(
            title='Test <script>alert("xss")</script> & "quotes"',
            content="Content for XSS escaping test. " * 5,
            author_id=test_user.id,
            is_published=True,
        )
        db_session.add(post)
        await db_session.commit()
        await db_session.refresh(post)

        response = await client.get(f"/share/posts/{post.id}")
        assert response.status_code == 200
        body = response.text
        assert "<script>" not in body
        assert "&lt;script&gt;" in body or "&amp;lt;script&amp;gt;" in body
