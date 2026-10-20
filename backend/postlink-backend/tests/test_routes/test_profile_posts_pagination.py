import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from src.crud.post import post_crud
from src.models.user import User
from src.schemas.post import PostCreate

pytestmark = pytest.mark.asyncio


async def _create_post(
        db_session: AsyncSession,
        author_id,
        *,
        title: str,
        is_published: bool = True,
) -> None:
    post_data = PostCreate(
        title=title,
        content="Published post content for profile pagination tests. " * 2,
        is_published=is_published,
    )
    await post_crud.create(db_session, post_data, author_id)


class TestProfilePostsPagination:
    async def test_get_my_posts_requires_auth(self, client: AsyncClient):
        response = await client.get("/users/me/posts")
        assert response.status_code == 401

    async def test_get_my_drafts_requires_auth(self, client: AsyncClient):
        response = await client.get("/users/me/drafts")
        assert response.status_code == 401

    async def test_get_my_posts_empty(self, client: AsyncClient, auth_headers):
        response = await client.get("/users/me/posts", headers=auth_headers)

        assert response.status_code == 200
        data = response.json()
        assert data == {"items": [], "total": 0}

    async def test_get_my_drafts_empty(self, client: AsyncClient, auth_headers):
        response = await client.get("/users/me/drafts", headers=auth_headers)

        assert response.status_code == 200
        data = response.json()
        assert data == {"items": [], "total": 0}

    async def test_get_my_posts_pagination(
            self,
            client: AsyncClient,
            auth_headers,
            test_user: User,
            db_session: AsyncSession,
    ):
        for index in range(3):
            await _create_post(
                db_session,
                test_user.id,
                title=f"My post {index}",
                is_published=True,
            )

        response = await client.get(
            "/users/me/posts",
            params={"skip": 0, "limit": 2},
            headers=auth_headers,
        )

        assert response.status_code == 200
        data = response.json()
        assert data["total"] == 3
        assert len(data["items"]) == 2
        assert "preview" in data["items"][0]
        assert "comments_count" in data["items"][0]

        page_two = await client.get(
            "/users/me/posts",
            params={"skip": 2, "limit": 2},
            headers=auth_headers,
        )
        assert page_two.status_code == 200
        page_two_data = page_two.json()
        assert page_two_data["total"] == 3
        assert len(page_two_data["items"]) == 1

    async def test_get_my_posts_excludes_drafts(
            self,
            client: AsyncClient,
            auth_headers,
            test_user: User,
            db_session: AsyncSession,
    ):
        await _create_post(
            db_session,
            test_user.id,
            title="Published only",
            is_published=True,
        )
        await _create_post(
            db_session,
            test_user.id,
            title="Draft only",
            is_published=False,
        )

        response = await client.get("/users/me/posts", headers=auth_headers)

        assert response.status_code == 200
        data = response.json()
        assert data["total"] == 1
        assert data["items"][0]["title"] == "Published only"

    async def test_get_my_drafts_pagination(
            self,
            client: AsyncClient,
            auth_headers,
            test_user: User,
            db_session: AsyncSession,
    ):
        await _create_post(
            db_session,
            test_user.id,
            title="Published post",
            is_published=True,
        )
        for index in range(2):
            await _create_post(
                db_session,
                test_user.id,
                title=f"Draft {index}",
                is_published=False,
            )

        response = await client.get("/users/me/drafts", headers=auth_headers)

        assert response.status_code == 200
        data = response.json()
        assert data["total"] == 2
        assert len(data["items"]) == 2
        titles = {item["title"] for item in data["items"]}
        assert titles == {"Draft 0", "Draft 1"}
