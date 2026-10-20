# tests/test_crud/test_post_crud.py
import pytest
from uuid import UUID
from sqlalchemy.ext.asyncio import AsyncSession

from src.models.post import Post
from src.models.user import User
from src.crud.post import PostCRUD, generate_preview
from src.schemas.post import PostCreate, PostUpdate


@pytest.mark.asyncio
class TestPostCRUD:
    """Тесты для PostCRUD"""

    async def test_create_post(self, db_session: AsyncSession, test_user: User, redis_client):
        """Тест создания поста"""
        post_crud = PostCRUD()
        post_crud.redis = redis_client

        content_50 = "Это тестовый контент для проверки создания поста. "
        assert len(content_50) >= 50

        post_data = PostCreate(
            title="Test Post Title",
            content=content_50,
            image_urls=["http://example.com/image1.jpg"]
        )

        post = await post_crud.create(
            db=db_session,
            post_data=post_data,
            author_id=test_user.id
        )

        assert post.id is not None
        assert isinstance(post.id, UUID)
        assert post.title == post_data.title
        assert post.content == post_data.content

    async def test_get_all(self, db_session: AsyncSession, test_user: User):
        """Тест получения всех постов"""
        post_crud = PostCRUD()

        content_template = "X" * 50

        posts_data = [
            PostCreate(title="Post 1", content=content_template),
            PostCreate(title="Post 2", content=content_template),
            PostCreate(title="Post 3", content=content_template)
        ]

        for data in posts_data:
            await post_crud.create(db_session, data, test_user.id)

        posts = await post_crud.get_all(db_session)

        assert len(posts) == 3
        for post in posts:
            assert len(post.content) >= 50

    async def test_update_post(self, db_session: AsyncSession, test_post: Post, redis_client):
        """Тест обновления поста"""
        post_crud = PostCRUD()
        post_crud.redis = redis_client

        new_content = "A" * 50

        update_data = PostUpdate(
            title="Updated Title",
            content=new_content,
            image_urls=["http://example.com/new_image.jpg"],
            is_published=False
        )

        updated_post = await post_crud.update(
            db_session,
            test_post.id,
            update_data
        )

        assert updated_post is not None
        assert updated_post.title == "Updated Title"
        assert updated_post.content == new_content

    async def test_delete_post(self, db_session: AsyncSession, test_post: Post, redis_client):
        """Тест удаления поста"""
        post_crud = PostCRUD(redis_client=redis_client)

        await redis_client.set(f"post:{test_post.id}", "test_data")

        saved = await redis_client.get(f"post:{test_post.id}")
        assert saved == "test_data"

        deleted_post = await post_crud.delete(db_session, test_post.id)
        assert deleted_post is not None

        redis_value = await redis_client.get(f"post:{test_post.id}")
        assert redis_value is None

    # ЭТОТ ТЕСТ НЕ ДОЛЖЕН ИМЕТЬ asyncio МАРКЕР!
    def test_generate_preview(self):
        """Тест функции generate_preview"""
        # Короткий текст (<300) - возвращается как есть
        short_text = "Short text"
        preview = generate_preview(short_text)
        assert preview == short_text
        assert len(preview) <= 300

        # Текст ровно 300 символов
        text_300 = "a" * 300
        preview = generate_preview(text_300)
        assert preview == text_300
        assert len(preview) == 300
        assert not preview.endswith("...")

        # Длинный текст (>300) - обрезается до <=300
        long_text = "word " * 100
        preview = generate_preview(long_text)
        assert len(preview) <= 300
        assert preview.endswith("...")