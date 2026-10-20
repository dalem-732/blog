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
        content="Published post content for feed pagination tests. " * 2,
        is_published=is_published,
    )
    await post_crud.create(db_session, post_data, author_id)


class TestPostsFeedPagination:
    async def test_get_posts_empty(self, client: AsyncClient):
        response = await client.get("/posts")

        assert response.status_code == 200
        assert response.json() == {"items": [], "total": 0}

    async def test_get_posts_pagination(
            self,
            client: AsyncClient,
            test_user: User,
            db_session: AsyncSession,
    ):
        for index in range(3):
            await _create_post(
                db_session,
                test_user.id,
                title=f"Feed post {index}",
                is_published=True,
            )

        response = await client.get("/posts", params={"skip": 0, "limit": 2})

        assert response.status_code == 200
        data = response.json()
        assert data["total"] == 3
        assert len(data["items"]) == 2
        assert "preview" in data["items"][0]
        assert "comments_count" in data["items"][0]

        page_two = await client.get("/posts", params={"skip": 2, "limit": 2})
        assert page_two.status_code == 200
        page_two_data = page_two.json()
        assert page_two_data["total"] == 3
        assert len(page_two_data["items"]) == 1

    async def test_get_posts_excludes_drafts(
            self,
            client: AsyncClient,
            test_user: User,
            db_session: AsyncSession,
    ):
        await _create_post(
            db_session,
            test_user.id,
            title="Published feed post",
            is_published=True,
        )
        await _create_post(
            db_session,
            test_user.id,
            title="Draft feed post",
            is_published=False,
        )

        response = await client.get("/posts")

        assert response.status_code == 200
        data = response.json()
        assert data["total"] == 1
        assert data["items"][0]["title"] == "Published feed post"

    async def test_get_posts_filter_by_author(
            self,
            client: AsyncClient,
            test_user: User,
            test_admin: User,
            db_session: AsyncSession,
    ):
        await _create_post(
            db_session,
            test_user.id,
            title="User feed post",
            is_published=True,
        )
        await _create_post(
            db_session,
            test_admin.id,
            title="Admin feed post",
            is_published=True,
        )

        response = await client.get("/posts", params={"author_id": str(test_user.id)})

        assert response.status_code == 200
        data = response.json()
        assert data["total"] == 1
        assert data["items"][0]["title"] == "User feed post"
