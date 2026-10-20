from __future__ import annotations

from datetime import date, datetime, timezone
from fastapi import UploadFile
from sqlalchemy import select, func, or_, and_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from typing import Dict, Optional, List, Set, Tuple
from uuid import UUID

from src.models.post import Post
from src.models.like import Like
from src.models.comment import Comment
from src.models.saved_post import SavedPost
from src.models.user import User
from src.schemas.post import PostCreate, PostUpdate, PostFilterParams, DraftFilterParams
from src.services.image_service import image_service

# ──────────────────────────────────────────────
# Константы сортировки
# ──────────────────────────────────────────────
SORT_NEWEST   = "newest"
SORT_OLDEST   = "oldest"
SORT_COMMENTS = "comments"
SORT_LIKES    = "likes"
SORT_SAVES    = "saves"
SORT_SAVED_AT = "saved_at"

ORDER_ASC  = "asc"
ORDER_DESC = "desc"
VALID_ORDERS = frozenset({ORDER_ASC, ORDER_DESC})

VALID_SORTS_FEED    = {SORT_NEWEST, SORT_OLDEST, SORT_COMMENTS, SORT_LIKES, SORT_SAVES}
VALID_SORTS_DRAFTS  = {SORT_NEWEST, SORT_OLDEST, SORT_COMMENTS, SORT_LIKES, SORT_SAVES}
VALID_SORTS_SAVED   = {SORT_NEWEST, SORT_OLDEST, SORT_COMMENTS, SORT_LIKES, SORT_SAVES, SORT_SAVED_AT}


def _is_descending(sort: Optional[str], order: Optional[str]) -> bool:
    """
    Определить направление сортировки.
    newest/oldest — фиксированные алиасы (обратная совместимость);
    для остальных sort order=asc|desc, по умолчанию desc.
    """
    if sort == SORT_OLDEST:
        return False
    if sort == SORT_NEWEST:
        return True
    if order in VALID_ORDERS:
        return order == ORDER_DESC
    return True


def _count_order(count_col, tie_col, descending: bool) -> list:
    count = func.coalesce(count_col, 0)
    if descending:
        return [count.desc(), tie_col.desc()]
    return [count.asc(), tie_col.asc()]


def _date_order(col, descending: bool) -> list:
    return [col.desc() if descending else col.asc()]


def generate_preview(content: str, max_length: int = 300) -> str:
    if len(content) <= max_length:
        return content
    trimmed = content[:max_length - 3]
    last_space = trimmed.rfind(" ")
    if last_space > 0:
        trimmed = trimmed[:last_space]
    return trimmed + "..."


# ──────────────────────────────────────────────
# Вспомогательный: подзапросы агрегатов
# ──────────────────────────────────────────────

def _likes_subq():
    """Подзапрос: количество лайков по post_id."""
    return (
        select(Like.post_id, func.count(Like.id).label("likes_count"))
        .group_by(Like.post_id)
        .subquery()
    )


def _comments_subq():
    """Подзапрос: количество комментариев по post_id."""
    return (
        select(Comment.post_id, func.count(Comment.id).label("comments_count"))
        .group_by(Comment.post_id)
        .subquery()
    )


def _saves_subq():
    """Подзапрос: количество сохранений по post_id."""
    return (
        select(SavedPost.post_id, func.count(SavedPost.id).label("saves_count"))
        .group_by(SavedPost.post_id)
        .subquery()
    )


def _apply_search(query, search: Optional[str]):
    """Добавить ilike-фильтр по title, preview и username автора."""
    if not search or not search.strip():
        return query
    term = f"%{search.strip()}%"
    return query.where(
        or_(
            Post.title.ilike(term),
            Post.preview.ilike(term),
            User.username.ilike(term),
        )
    )


def _apply_popular(query, lq, cq, sq, popular: bool):
    """
    popular=true: посты с likes_count>=1 OR saves_count>=1 OR comments_count>=1.
    Требует что lq/cq/sq уже в outerjoin.
    """
    if not popular:
        return query
    return query.where(
        or_(
            func.coalesce(lq.c.likes_count, 0) >= 1,
            func.coalesce(sq.c.saves_count, 0) >= 1,
            func.coalesce(cq.c.comments_count, 0) >= 1,
        )
    )


def _apply_date_range(query, col, from_date: Optional[date], to_date: Optional[date]):
    """Добавить фильтр по диапазону дат на заданную колонку."""
    if from_date:
        dt_from = datetime(from_date.year, from_date.month, from_date.day, tzinfo=timezone.utc)
        query = query.where(col >= dt_from)
    if to_date:
        dt_to = datetime(to_date.year, to_date.month, to_date.day, 23, 59, 59, tzinfo=timezone.utc)
        query = query.where(col <= dt_to)
    return query


def _resolve_sort_feed(sort: Optional[str], order: Optional[str], lq, cq, sq) -> list:
    """Вернуть order_by-выражения для feed / my posts."""
    descending = _is_descending(sort, order)

    if sort == SORT_OLDEST:
        return [Post.published_at.asc()]
    if sort == SORT_NEWEST:
        return [Post.published_at.desc()]
    if sort == SORT_COMMENTS:
        return _count_order(cq.c.comments_count, Post.published_at, descending)
    if sort == SORT_LIKES:
        return _count_order(lq.c.likes_count, Post.published_at, descending)
    if sort == SORT_SAVES:
        return _count_order(sq.c.saves_count, Post.published_at, descending)
    return _date_order(Post.published_at, descending)


def _resolve_sort_drafts(sort: Optional[str], order: Optional[str], lq, cq, sq) -> list:
    """newest/oldest на черновиках сортируют по updated_at."""
    descending = _is_descending(sort, order)

    if sort == SORT_OLDEST:
        return [Post.updated_at.asc()]
    if sort == SORT_NEWEST:
        return [Post.updated_at.desc()]
    if sort == SORT_COMMENTS:
        return _count_order(cq.c.comments_count, Post.updated_at, descending)
    if sort == SORT_LIKES:
        return _count_order(lq.c.likes_count, Post.updated_at, descending)
    if sort == SORT_SAVES:
        return _count_order(sq.c.saves_count, Post.updated_at, descending)
    return _date_order(Post.updated_at, descending)


def _resolve_sort_saved(sort: Optional[str], order: Optional[str], lq, cq, sq) -> list:
    """Saved: дополнительно поддерживает saved_at (default)."""
    descending = _is_descending(sort, order)

    if sort == SORT_NEWEST:
        return _date_order(Post.published_at, descending)
    if sort == SORT_OLDEST:
        return [Post.published_at.asc()]
    if sort == SORT_COMMENTS:
        return _count_order(cq.c.comments_count, Post.published_at, descending)
    if sort == SORT_LIKES:
        return _count_order(lq.c.likes_count, Post.published_at, descending)
    if sort == SORT_SAVES:
        return _count_order(sq.c.saves_count, Post.published_at, descending)
    return _date_order(SavedPost.created_at, descending)


class PostCRUD:
    def __init__(self, redis_client=None):
        self.redis = redis_client

    # ──────────────────────────────────────────────
    # Базовые операции
    # ──────────────────────────────────────────────

    async def get_by_id(self, db: AsyncSession, post_id: UUID) -> Optional[Post]:
        result = await db.execute(select(Post).where(Post.id == post_id))
        return result.scalar_one_or_none()

    async def get_all(self, db: AsyncSession) -> List[Post]:
        result = await db.execute(select(Post))
        return result.scalars().all()

    async def create(
        self,
        db: AsyncSession,
        post_data: PostCreate,
        author_id: UUID,
        image_files: List[UploadFile] = None,
    ) -> Post:
        try:
            new_post = Post(
                title=post_data.title,
                content=post_data.content,
                author_id=author_id,
                image_urls=post_data.image_urls or [],
                is_published=True if post_data.is_published is None else post_data.is_published,
            )
            new_post.preview = generate_preview(post_data.content)
            if image_files:
                new_post.image_urls = await image_service.upload_images(image_files)
            db.add(new_post)
            await db.commit()
            await db.refresh(new_post)
            return new_post
        except Exception:
            await db.rollback()
            raise

    async def update(self, db: AsyncSession, post_id: UUID, post_data: PostUpdate) -> Optional[Post]:
        result = await db.execute(select(Post).where(Post.id == post_id))
        post = result.scalar_one_or_none()
        if post:
            if post_data.title is not None:
                post.title = post_data.title
            if post_data.content is not None:
                post.content = post_data.content
                post.preview = generate_preview(post_data.content)
            if post_data.image_urls is not None:
                post.image_urls = post_data.image_urls
            if post_data.is_published is not None:
                post.is_published = post_data.is_published
            await db.commit()
            await db.refresh(post)
        return post

    async def delete(self, db: AsyncSession, post_id: UUID) -> Optional[Post]:
        result = await db.execute(select(Post).where(Post.id == post_id))
        post = result.scalar_one_or_none()
        if post:
            await db.delete(post)
            await db.commit()
            if hasattr(self, "redis") and self.redis:
                await self.redis.delete(f"post:{post.id}")
        return post

    # ──────────────────────────────────────────────
    # Лайки
    # ──────────────────────────────────────────────

    async def like_post(self, db: AsyncSession, user_id: UUID, post_id: UUID) -> Like:
        existing = await db.execute(
            select(Like).where(Like.user_id == user_id, Like.post_id == post_id)
        )
        if existing.scalar_one_or_none():
            raise Exception("User has already liked this post.")
        like = Like(user_id=user_id, post_id=post_id)
        db.add(like)
        await db.commit()
        await db.refresh(like)
        return like

    async def unlike_post(self, db: AsyncSession, user_id: UUID, post_id: UUID) -> Optional[Like]:
        result = await db.execute(
            select(Like).where(Like.user_id == user_id, Like.post_id == post_id)
        )
        like = result.scalar_one_or_none()
        if like:
            await db.delete(like)
            await db.commit()
        return like

    async def get_likes_count(self, db: AsyncSession, post_id: UUID) -> int:
        result = await db.execute(select(func.count(Like.id)).where(Like.post_id == post_id))
        return result.scalar() or 0

    async def get_liked_post_ids(self, db: AsyncSession, user_id: UUID, post_ids: List[UUID]) -> Set[UUID]:
        if not post_ids:
            return set()
        result = await db.execute(
            select(Like.post_id).where(Like.user_id == user_id, Like.post_id.in_(post_ids))
        )
        return set(result.scalars().all())

    # ──────────────────────────────────────────────
    # Батч-счётчики (без N+1)
    # ──────────────────────────────────────────────

    async def get_likes_counts_by_post_ids(self, db: AsyncSession, post_ids: List[UUID]) -> Dict[UUID, int]:
        if not post_ids:
            return {}
        result = await db.execute(
            select(Like.post_id, func.count(Like.id))
            .where(Like.post_id.in_(post_ids))
            .group_by(Like.post_id)
        )
        return {row[0]: row[1] for row in result.all()}

    async def get_comments_counts_by_post_ids(self, db: AsyncSession, post_ids: List[UUID]) -> Dict[UUID, int]:
        if not post_ids:
            return {}
        result = await db.execute(
            select(Comment.post_id, func.count(Comment.id))
            .where(Comment.post_id.in_(post_ids))
            .group_by(Comment.post_id)
        )
        return {row[0]: row[1] for row in result.all()}

    async def get_saves_counts_by_post_ids(self, db: AsyncSession, post_ids: List[UUID]) -> Dict[UUID, int]:
        """[NEW] Количество сохранений по каждому post_id одним запросом."""
        if not post_ids:
            return {}
        result = await db.execute(
            select(SavedPost.post_id, func.count(SavedPost.id))
            .where(SavedPost.post_id.in_(post_ids))
            .group_by(SavedPost.post_id)
        )
        return {row[0]: row[1] for row in result.all()}

    # ──────────────────────────────────────────────
    # Универсальный list-запрос (feed, my posts, saved, drafts)
    # ──────────────────────────────────────────────

    async def get_paginated(
        self,
        db: AsyncSession,
        *,
        skip: int,
        limit: int,
        is_published: bool = True,
        author_id: Optional[UUID] = None,
        search: Optional[str] = None,
        sort: Optional[str] = SORT_NEWEST,
        sort_order: Optional[str] = None,
        popular: bool = False,
        published_from: Optional[date] = None,
        published_to: Optional[date] = None,
    ) -> Tuple[List[Post], int]:
        """
        Универсальный метод для GET /posts и GET /users/me/posts.

        Подзапросы агрегатов подключаются через outerjoin — нет N+1,
        нет постобработки пагинированной страницы.
        total считается с теми же фильтрами, без skip/limit.
        """
        lq = _likes_subq()
        cq = _comments_subq()
        sq = _saves_subq()

        base = (
            select(Post)
            .join(User, User.id == Post.author_id)
            .outerjoin(lq, lq.c.post_id == Post.id)
            .outerjoin(cq, cq.c.post_id == Post.id)
            .outerjoin(sq, sq.c.post_id == Post.id)
            .options(selectinload(Post.author))
            .where(Post.is_published == is_published)
        )

        if author_id is not None:
            base = base.where(Post.author_id == author_id)

        base = _apply_search(base, search)
        base = _apply_date_range(base, Post.published_at, published_from, published_to)
        base = _apply_popular(base, lq, cq, sq, popular)

        # total с фильтрами
        count_q = select(func.count()).select_from(base.subquery())
        total = (await db.execute(count_q)).scalar() or 0

        order_by = _resolve_sort_feed(sort, sort_order, lq, cq, sq)
        rows = await db.execute(base.order_by(*order_by).offset(skip).limit(limit))
        posts = list(rows.scalars().unique().all())
        return posts, total

    async def get_paginated_drafts(
        self,
        db: AsyncSession,
        author_id: UUID,
        *,
        skip: int,
        limit: int,
        search: Optional[str] = None,
        sort: Optional[str] = SORT_NEWEST,
        sort_order: Optional[str] = None,
        popular: bool = False,
        updated_from: Optional[date] = None,
        updated_to: Optional[date] = None,
    ) -> Tuple[List[Post], int]:
        """
        GET /users/me/drafts.
        newest/oldest сортируют по updated_at; диапазон дат тоже по updated_at.
        """
        lq = _likes_subq()
        cq = _comments_subq()
        sq = _saves_subq()

        base = (
            select(Post)
            .join(User, User.id == Post.author_id)
            .outerjoin(lq, lq.c.post_id == Post.id)
            .outerjoin(cq, cq.c.post_id == Post.id)
            .outerjoin(sq, sq.c.post_id == Post.id)
            .options(selectinload(Post.author))
            .where(Post.is_published == False, Post.author_id == author_id)
        )

        base = _apply_search(base, search)
        base = _apply_date_range(base, Post.updated_at, updated_from, updated_to)
        base = _apply_popular(base, lq, cq, sq, popular)

        count_q = select(func.count()).select_from(base.subquery())
        total = (await db.execute(count_q)).scalar() or 0

        order_by = _resolve_sort_drafts(sort, sort_order, lq, cq, sq)
        rows = await db.execute(base.order_by(*order_by).offset(skip).limit(limit))
        return list(rows.scalars().unique().all()), total

    async def get_paginated_saved(
        self,
        db: AsyncSession,
        user_id: UUID,
        *,
        skip: int,
        limit: int,
        search: Optional[str] = None,
        sort: Optional[str] = SORT_SAVED_AT,
        sort_order: Optional[str] = None,
        popular: bool = False,
        published_from: Optional[date] = None,
        published_to: Optional[date] = None,
    ) -> Tuple[List[Post], int]:
        """
        GET /posts/saved.
        Переведён на пагинацию { items, total }.
        Default sort — saved_at DESC (по времени сохранения).
        """
        lq = _likes_subq()
        cq = _comments_subq()
        sq = _saves_subq()

        base = (
            select(Post)
            .join(SavedPost, SavedPost.post_id == Post.id)
            .join(User, User.id == Post.author_id)
            .outerjoin(lq, lq.c.post_id == Post.id)
            .outerjoin(cq, cq.c.post_id == Post.id)
            .outerjoin(sq, sq.c.post_id == Post.id)
            .options(selectinload(Post.author))
            .where(SavedPost.user_id == user_id, Post.is_published == True)
        )

        base = _apply_search(base, search)
        base = _apply_date_range(base, Post.published_at, published_from, published_to)
        base = _apply_popular(base, lq, cq, sq, popular)

        count_q = select(func.count()).select_from(base.subquery())
        total = (await db.execute(count_q)).scalar() or 0

        order_by = _resolve_sort_saved(sort, sort_order, lq, cq, sq)
        rows = await db.execute(base.order_by(*order_by).offset(skip).limit(limit))
        return list(rows.scalars().unique().all()), total

    # ──────────────────────────────────────────────
    # Устаревший метод — оставлен для совместимости
    # ──────────────────────────────────────────────

    async def get_paginated_by_author(
        self,
        db: AsyncSession,
        author_id: UUID,
        *,
        is_published: bool,
        skip: int,
        limit: int,
    ) -> Tuple[List[Post], int]:
        """
        Простой вариант без фильтров — используется внутри user.py
        для /users/{user_id}/posts (публичный профиль другого юзера).
        """
        return await self.get_paginated(
            db,
            skip=skip,
            limit=limit,
            is_published=is_published,
            author_id=author_id,
        )

    async def get_drafts_by_user(self, db: AsyncSession, user_id: UUID) -> List[Post]:
        result = await db.execute(
            select(Post).where(Post.author_id == user_id, Post.is_published == False)
        )
        return result.scalars().all()

    async def get_posts_by_user_id(self, db: AsyncSession, user_id: UUID) -> List[Post]:
        result = await db.execute(
            select(Post)
            .where(Post.author_id == user_id, Post.is_published == True)
            .options(selectinload(Post.author))
            .order_by(Post.published_at.desc())
        )
        return list(result.scalars().unique().all())

    async def get_all_by_author_id(self, db: AsyncSession, author_id: UUID) -> List[Post]:
        """Все посты автора (published + drafts) для очистки при удалении аккаунта."""
        result = await db.execute(
            select(Post).where(Post.author_id == author_id)
        )
        return list(result.scalars().all())


post_crud = PostCRUD()
