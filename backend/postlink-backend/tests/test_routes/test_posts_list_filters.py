import uuid
from datetime import datetime, timedelta, timezone
from typing import Dict

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.auth.jwt import AuthService
from src.crud.comment import comment_crud
from src.crud.post import post_crud
from src.crud.saved_post import saved_post_crud
from src.models.post import Post
from src.models.saved_post import SavedPost
from src.models.user import User
from src.schemas.comment import CommentCreate
from src.schemas.post import PostCreate

pytestmark = pytest.mark.asyncio

CONTENT = "Published post content for list filter tests. " * 2


def _auth_headers(user: User) -> Dict[str, str]:
    token = AuthService.create_access_token({"sub": str(user.id)})
    return {
        "Authorization": f"Bearer {token}",
        "Cookie": f"access_token={token}",
    }


async def _create_post(
    db_session: AsyncSession,
    author_id,
    *,
    title: str,
    is_published: bool = True,
) -> Post:
    post_data = PostCreate(
        title=title,
        content=CONTENT,
        is_published=is_published,
    )
    return await post_crud.create(db_session, post_data, author_id)


async def _set_published_at(
    db_session: AsyncSession,
    post: Post,
    published_at: datetime,
) -> None:
    post.published_at = published_at
    await db_session.commit()
    await db_session.refresh(post)


async def _add_comment(db_session: AsyncSession, post_id, user_id) -> None:
    await comment_crud.create(
        db_session,
        CommentCreate(
            post_id=post_id,
            user_id=user_id,
            redis_message_id=f"msg_{uuid.uuid4()}",
        ),
    )


class TestPostsFeedFilters:
    async def test_search_finds_post_not_on_first_page(
        self,
        client: AsyncClient,
        test_user: User,
        db_session: AsyncSession,
    ):
        base = datetime(2026, 1, 1, tzinfo=timezone.utc)
        searchable = await _create_post(
            db_session,
            test_user.id,
            title=f"Old post {uuid.uuid4().hex[:6]} searchable",
        )
        middle = await _create_post(db_session, test_user.id, title="Middle post")
        newest = await _create_post(db_session, test_user.id, title="Newest post")

        await _set_published_at(db_session, searchable, base)
        await _set_published_at(db_session, middle, base + timedelta(days=1))
        await _set_published_at(db_session, newest, base + timedelta(days=2))

        page_one = await client.get("/posts", params={"skip": 0, "limit": 2})
        assert page_one.status_code == 200
        page_one_ids = {item["id"] for item in page_one.json()["items"]}
        assert str(searchable.id) not in page_one_ids

        search_term = searchable.title.split()[-1]
        response = await client.get("/posts", params={"search": search_term})
        assert response.status_code == 200
        data = response.json()
        assert data["total"] == 1
        assert len(data["items"]) == 1
        assert data["items"][0]["id"] == str(searchable.id)

    async def test_sort_comments(
        self,
        client: AsyncClient,
        test_user: User,
        db_session: AsyncSession,
    ):
        low = await _create_post(db_session, test_user.id, title="Few comments")
        high = await _create_post(db_session, test_user.id, title="Many comments")
        await _add_comment(db_session, high.id, test_user.id)
        await _add_comment(db_session, high.id, test_user.id)

        response = await client.get("/posts", params={"sort": "comments"})
        assert response.status_code == 200
        items = response.json()["items"]
        assert items[0]["id"] == str(high.id)
        assert items[0]["comments_count"] == 2

    async def test_sort_comments_asc(
        self,
        client: AsyncClient,
        test_user: User,
        db_session: AsyncSession,
    ):
        high = await _create_post(db_session, test_user.id, title="Many comments")
        low = await _create_post(db_session, test_user.id, title="Few comments")
        await _add_comment(db_session, high.id, test_user.id)
        await _add_comment(db_session, high.id, test_user.id)

        response = await client.get(
            "/posts",
            params={"sort": "comments", "order": "asc"},
        )
        assert response.status_code == 200
        items = response.json()["items"]
        assert items[0]["id"] == str(low.id)
        assert items[-1]["id"] == str(high.id)

    async def test_sort_likes(
        self,
        client: AsyncClient,
        test_user: User,
        db_session: AsyncSession,
    ):
        await _create_post(db_session, test_user.id, title="No likes")
        liked = await _create_post(db_session, test_user.id, title="Liked post")
        await post_crud.like_post(db_session, test_user.id, liked.id)

        response = await client.get("/posts", params={"sort": "likes"})
        assert response.status_code == 200
        items = response.json()["items"]
        assert items[0]["id"] == str(liked.id)
        assert items[0]["likes_count"] == 1

    async def test_sort_likes_asc(
        self,
        client: AsyncClient,
        test_user: User,
        db_session: AsyncSession,
    ):
        liked = await _create_post(db_session, test_user.id, title="Liked post")
        await _create_post(db_session, test_user.id, title="No likes")
        await post_crud.like_post(db_session, test_user.id, liked.id)

        response = await client.get(
            "/posts",
            params={"sort": "likes", "order": "asc"},
        )
        assert response.status_code == 200
        items = response.json()["items"]
        assert items[0]["likes_count"] == 0
        assert items[-1]["id"] == str(liked.id)

    async def test_sort_saves(
        self,
        client: AsyncClient,
        test_user: User,
        db_session: AsyncSession,
    ):
        await _create_post(db_session, test_user.id, title="Not saved")
        saved = await _create_post(db_session, test_user.id, title="Saved post")
        await saved_post_crud.save_post(db_session, test_user.id, saved.id)

        response = await client.get("/posts", params={"sort": "saves"})
        assert response.status_code == 200
        items = response.json()["items"]
        assert items[0]["id"] == str(saved.id)
        assert items[0]["saves_count"] == 1

    async def test_popular_excludes_inactive_posts(
        self,
        client: AsyncClient,
        test_user: User,
        db_session: AsyncSession,
    ):
        inactive = await _create_post(db_session, test_user.id, title="Inactive post")
        active = await _create_post(db_session, test_user.id, title="Active post")
        await post_crud.like_post(db_session, test_user.id, active.id)

        response = await client.get("/posts", params={"popular": "true"})
        assert response.status_code == 200
        data = response.json()
        ids = {item["id"] for item in data["items"]}
        assert str(active.id) in ids
        assert str(inactive.id) not in ids

    async def test_invalid_published_date_range_returns_422(self, client: AsyncClient):
        response = await client.get(
            "/posts",
            params={"published_from": "2026-06-10", "published_to": "2026-06-01"},
        )
        assert response.status_code == 422

    async def test_list_includes_saves_count(
        self,
        client: AsyncClient,
        test_user: User,
        db_session: AsyncSession,
    ):
        await _create_post(db_session, test_user.id, title="Post with saves field")
        response = await client.get("/posts")
        assert response.status_code == 200
        assert "saves_count" in response.json()["items"][0]


class TestProfilePostsFilters:
    async def test_my_posts_search_filters_total(
        self,
        client: AsyncClient,
        test_user: User,
        db_session: AsyncSession,
    ):
        await _create_post(db_session, test_user.id, title="Profile alpha")
        await _create_post(db_session, test_user.id, title="Profile beta unique")

        response = await client.get(
            "/users/me/posts",
            params={"search": "unique"},
            headers=_auth_headers(test_user),
        )
        assert response.status_code == 200
        data = response.json()
        assert data["total"] == 1
        assert data["items"][0]["title"] == "Profile beta unique"

    async def test_my_posts_search_by_author_username(
        self,
        client: AsyncClient,
        test_user: User,
        db_session: AsyncSession,
    ):
        await _create_post(db_session, test_user.id, title="Any title")
        response = await client.get(
            "/users/me/posts",
            params={"search": test_user.username},
            headers=_auth_headers(test_user),
        )
        assert response.status_code == 200
        assert response.json()["total"] >= 1


class TestDraftsFilters:
    async def test_drafts_updated_date_range(
        self,
        client: AsyncClient,
        test_user: User,
        db_session: AsyncSession,
    ):
        inside = await _create_post(
            db_session,
            test_user.id,
            title="Draft inside range",
            is_published=False,
        )
        outside = await _create_post(
            db_session,
            test_user.id,
            title="Draft outside range",
            is_published=False,
        )
        inside.updated_at = datetime(2026, 6, 10, 12, 0, tzinfo=timezone.utc)
        outside.updated_at = datetime(2026, 7, 10, 12, 0, tzinfo=timezone.utc)
        await db_session.commit()

        response = await client.get(
            "/users/me/drafts",
            params={"updated_from": "2026-06-01", "updated_to": "2026-06-30"},
            headers=_auth_headers(test_user),
        )
        assert response.status_code == 200
        data = response.json()
        assert data["total"] == 1
        assert data["items"][0]["id"] == str(inside.id)

    async def test_invalid_updated_date_range_returns_422(
        self,
        client: AsyncClient,
        test_user: User,
    ):
        response = await client.get(
            "/users/me/drafts",
            params={"updated_from": "2026-06-10", "updated_to": "2026-06-01"},
            headers=_auth_headers(test_user),
        )
        assert response.status_code == 422


class TestSavedPostsFilters:
    async def test_saved_returns_items_and_total(
        self,
        client: AsyncClient,
        test_user: User,
        db_session: AsyncSession,
    ):
        post = await _create_post(db_session, test_user.id, title="Saved item")
        await saved_post_crud.save_post(db_session, test_user.id, post.id)

        response = await client.get("/posts/saved", headers=_auth_headers(test_user))
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data["items"], list)
        assert data["total"] == 1
        assert data["items"][0]["id"] == str(post.id)
        assert "saves_count" in data["items"][0]

    async def test_saved_pagination(
        self,
        client: AsyncClient,
        test_user: User,
        db_session: AsyncSession,
    ):
        for index in range(3):
            post = await _create_post(db_session, test_user.id, title=f"Saved {index}")
            await saved_post_crud.save_post(db_session, test_user.id, post.id)

        response = await client.get(
            "/posts/saved",
            params={"skip": 1, "limit": 1},
            headers=_auth_headers(test_user),
        )
        assert response.status_code == 200
        data = response.json()
        assert data["total"] == 3
        assert len(data["items"]) == 1

    async def test_saved_default_sort_by_saved_at(
        self,
        client: AsyncClient,
        test_user: User,
        db_session: AsyncSession,
    ):
        older = await _create_post(db_session, test_user.id, title="Saved older")
        newer = await _create_post(db_session, test_user.id, title="Saved newer")
        await saved_post_crud.save_post(db_session, test_user.id, older.id)
        await saved_post_crud.save_post(db_session, test_user.id, newer.id)

        result = await db_session.execute(
            select(SavedPost).where(
                SavedPost.user_id == test_user.id,
                SavedPost.post_id.in_([older.id, newer.id]),
            )
        )
        saved_rows = {row.post_id: row for row in result.scalars().all()}
        saved_rows[older.id].created_at = datetime(2026, 1, 1, tzinfo=timezone.utc)
        saved_rows[newer.id].created_at = datetime(2026, 2, 1, tzinfo=timezone.utc)
        await db_session.commit()

        response = await client.get("/posts/saved", headers=_auth_headers(test_user))
        assert response.status_code == 200
        items = response.json()["items"]
        assert items[0]["id"] == str(newer.id)

    async def test_saved_sort_by_saved_at_asc(
        self,
        client: AsyncClient,
        test_user: User,
        db_session: AsyncSession,
    ):
        older = await _create_post(db_session, test_user.id, title="Saved older asc")
        newer = await _create_post(db_session, test_user.id, title="Saved newer asc")
        await saved_post_crud.save_post(db_session, test_user.id, older.id)
        await saved_post_crud.save_post(db_session, test_user.id, newer.id)

        result = await db_session.execute(
            select(SavedPost).where(
                SavedPost.user_id == test_user.id,
                SavedPost.post_id.in_([older.id, newer.id]),
            )
        )
        saved_rows = {row.post_id: row for row in result.scalars().all()}
        saved_rows[older.id].created_at = datetime(2026, 1, 1, tzinfo=timezone.utc)
        saved_rows[newer.id].created_at = datetime(2026, 2, 1, tzinfo=timezone.utc)
        await db_session.commit()

        response = await client.get(
            "/posts/saved",
            params={"sort": "saved_at", "order": "asc"},
            headers=_auth_headers(test_user),
        )
        assert response.status_code == 200
        items = response.json()["items"]
        assert items[0]["id"] == str(older.id)

    async def test_invalid_sort_order_returns_422(self, client: AsyncClient):
        response = await client.get("/posts", params={"sort": "likes", "order": "sideways"})
        assert response.status_code == 422

    async def test_invalid_saved_date_range_returns_422(
        self,
        client: AsyncClient,
        test_user: User,
    ):
        response = await client.get(
            "/posts/saved",
            params={"published_from": "2026-06-10", "published_to": "2026-06-01"},
            headers=_auth_headers(test_user),
        )
        assert response.status_code == 422
