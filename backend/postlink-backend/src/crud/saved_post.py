from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from typing import List, Set
from uuid import UUID

from src.models.saved_post import SavedPost
from src.models.post import Post


class SavedPostCRUD:
    async def get_saved_post_ids(self, db: AsyncSession, user_id: UUID) -> Set[UUID]:
        result = await db.execute(
            select(SavedPost.post_id).where(SavedPost.user_id == user_id)
        )
        return set(result.scalars().all())

    async def get_saved_posts(self, db: AsyncSession, user_id: UUID) -> List[Post]:
        result = await db.execute(
            select(Post)
            .join(SavedPost, SavedPost.post_id == Post.id)
            .where(SavedPost.user_id == user_id)
            .options(selectinload(Post.author))
            .order_by(SavedPost.created_at.desc())
        )
        return list(result.scalars().unique().all())

    async def save_post(self, db: AsyncSession, user_id: UUID, post_id: UUID) -> SavedPost:
        post = await db.execute(select(Post).where(Post.id == post_id))
        if not post.scalar_one_or_none():
            return None

        existing = await db.execute(
            select(SavedPost).where(SavedPost.user_id == user_id, SavedPost.post_id == post_id)
        )
        if existing.scalar_one_or_none():
            return "already_saved"

        saved_post = SavedPost(user_id=user_id, post_id=post_id)
        db.add(saved_post)
        await db.commit()
        await db.refresh(saved_post)
        return saved_post

    async def unsave_post(self, db: AsyncSession, user_id: UUID, post_id: UUID) -> bool:
        result = await db.execute(
            select(SavedPost).where(SavedPost.user_id == user_id, SavedPost.post_id == post_id)
        )
        saved_post = result.scalar_one_or_none()
        if not saved_post:
            return False

        await db.delete(saved_post)
        await db.commit()
        return True


saved_post_crud = SavedPostCRUD()
