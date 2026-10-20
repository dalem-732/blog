# src/routes/posts.py
from fastapi import APIRouter, Depends, HTTPException, status, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List, Optional
from uuid import UUID
import logging

from src.core.database import get_db
from src.core.config import settings
from src.schemas.post import (
    PostCreate, PostUpdate, PostResponse,
    PostListResponse, PostListPageResponse,
    PostFilterParams, SavedFilterParams,
)
from src.schemas.like import LikeResponse, LikesCountResponse
from src.schemas.saved_post import SavedPostResponse
from src.crud.post import post_crud, VALID_SORTS_FEED, VALID_SORTS_SAVED, SORT_NEWEST, SORT_SAVED_AT
from src.crud.comment import comment_crud
from src.crud.saved_post import saved_post_crud
from src.auth.dependencies import require_current_user, get_current_user
from src.models.user import User
from src.models.post import Post
from src.utils.og_preview import build_og_html
from src.services.user_data_cleanup import cleanup_post_storage

router = APIRouter(tags=["Posts"])
logger = logging.getLogger(__name__)


# ──────────────────────────────────────────────
# Общий builder списка постов
# ──────────────────────────────────────────────

async def build_post_list_responses(
    db: AsyncSession,
    posts: list[Post],
    *,
    current_user: Optional[User] = None,
    saved_post_ids: Optional[set[UUID]] = None,
) -> list[PostListResponse]:
    """
    Собирает PostListResponse из списка постов.
    Все агрегаты (likes, comments, saves) — батчами, без N+1.
    """
    saved_post_ids = saved_post_ids or set()
    post_ids = [post.id for post in posts]

    likes_counts    = await post_crud.get_likes_counts_by_post_ids(db, post_ids)
    comments_counts = await post_crud.get_comments_counts_by_post_ids(db, post_ids)
    saves_counts    = await post_crud.get_saves_counts_by_post_ids(db, post_ids)

    liked_post_ids: set[UUID] = set()
    if current_user:
        liked_post_ids = await post_crud.get_liked_post_ids(db, current_user.id, post_ids)

    return [
        PostListResponse(
            id=post.id,
            title=post.title,
            preview=post.preview or post.content[:100] + "...",
            author_username=post.author.username,
            author_avatar=post.author.avatar_url,
            published_at=post.published_at,
            comments_count=comments_counts.get(post.id, 0),
            likes_count=likes_counts.get(post.id, 0),
            saves_count=saves_counts.get(post.id, 0),
            is_liked=post.id in liked_post_ids,
            is_saved=post.id in saved_post_ids,
            image_urls=post.image_urls or [],
        )
        for post in posts
    ]


# ──────────────────────────────────────────────
# GET /posts — лента с поиском, сортировкой, фильтрами
# ──────────────────────────────────────────────

@router.get("/posts", response_model=PostListPageResponse)
async def get_posts(
    author_id: Optional[UUID] = None,
    # [FIX] Depends(PostFilterParams) вместо ручного вызова конструктора.
    # FastAPI сам собирает query-параметры в модель и запускает Pydantic-валидацию
    # ДО входа в тело функции. ValidationError из @model_validator (например
    # published_from > published_to) автоматически конвертируется FastAPI
    # в RequestValidationError → HTTP 422, а не падает как необработанное
    # исключение → 500.
    params: PostFilterParams = Depends(),
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user),
):
    """Лента опубликованных постов с поиском, сортировкой и фильтрами."""
    # [FIX] Явный вызов validate_or_raise() — обходит баг FastAPI (issue #4974),
    # где @model_validator внутри Depends()-модели даёт 500 вместо 422.
    params.validate_or_raise()
    sort = params.sort if params.sort in VALID_SORTS_FEED else SORT_NEWEST

    posts, total = await post_crud.get_paginated(
        db,
        skip=params.skip,
        limit=params.limit,
        author_id=author_id,
        search=params.search,
        sort=sort,
        sort_order=params.order,
        popular=params.popular,
        published_from=params.published_from,
        published_to=params.published_to,
    )

    saved_post_ids: set[UUID] = set()
    if current_user:
        saved_post_ids = await saved_post_crud.get_saved_post_ids(db, current_user.id)

    items = await build_post_list_responses(
        db, posts, current_user=current_user, saved_post_ids=saved_post_ids
    )
    return PostListPageResponse(items=items, total=total)


# ──────────────────────────────────────────────
# GET /posts/saved — сохранённые посты (с пагинацией)
# ──────────────────────────────────────────────

@router.get("/posts/saved", response_model=PostListPageResponse)
async def get_saved_posts(
    # [FIX] Depends(SavedFilterParams) — та же причина что и выше.
    params: SavedFilterParams = Depends(),
    current_user: User = Depends(require_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Сохранённые посты текущего пользователя.
    Переведено на { items, total } + пагинация.
    Default sort — saved_at DESC.
    """
    # [FIX] Явный вызов validate_or_raise() — см. комментарий в GET /posts.
    params.validate_or_raise()
    sort = params.sort if params.sort in VALID_SORTS_SAVED else SORT_SAVED_AT

    posts, total = await post_crud.get_paginated_saved(
        db,
        current_user.id,
        skip=params.skip,
        limit=params.limit,
        search=params.search,
        sort=sort,
        sort_order=params.order,
        popular=params.popular,
        published_from=params.published_from,
        published_to=params.published_to,
    )

    saved_post_ids = {post.id for post in posts}
    items = await build_post_list_responses(
        db, posts, current_user=current_user, saved_post_ids=saved_post_ids
    )
    return PostListPageResponse(items=items, total=total)


# /posts/drafts ВЫШЕ /posts/{post_id}
@router.get("/posts/drafts", response_model=List[PostResponse], status_code=200)
async def get_user_drafts(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_current_user),
):
    """
    Черновики текущего пользователя (простой список без фильтров).
    Этот роут не поддерживает search/sort/popular — для этого есть
    GET /users/me/drafts с полным контрактом.
    """
    drafts = await post_crud.get_drafts_by_user(db=db, user_id=current_user.id)
    if not drafts:
        raise HTTPException(status_code=404, detail="No drafts found for this user.")
    draft_ids = [d.id for d in drafts]
    comments_counts = await post_crud.get_comments_counts_by_post_ids(db, draft_ids)
    # [FIX] Убран мёртвый вызов get_saves_counts_by_post_ids() —
    # PostResponse не содержит поля saves_count, результат никуда не шёл.
    return [
        PostResponse(
            id=d.id, title=d.title, content=d.content,
            author_id=d.author_id, author_username=d.author.username,
            author_avatar=d.author.avatar_url, image_urls=d.image_urls or [],
            preview=d.preview, is_published=d.is_published,
            published_at=d.published_at, updated_at=d.updated_at,
            comments_count=comments_counts.get(d.id, 0),
        )
        for d in drafts
    ]


@router.post("/posts", response_model=PostResponse, status_code=status.HTTP_201_CREATED)
async def create_post(
    post_data: PostCreate,
    current_user: User = Depends(require_current_user),
    db: AsyncSession = Depends(get_db),
):
    post = await post_crud.create(db, post_data, current_user.id)
    return PostResponse(
        id=post.id, title=post.title, content=post.content,
        author_id=post.author_id, author_username=current_user.username,
        author_avatar=current_user.avatar_url, image_urls=post.image_urls or [],
        preview=post.preview, is_published=post.is_published,
        published_at=post.published_at, updated_at=post.updated_at, comments_count=0,
    )


@router.post("/posts/draft", response_model=PostResponse, status_code=status.HTTP_201_CREATED)
async def save_draft(
    post_data: PostCreate,
    current_user: User = Depends(require_current_user),
    db: AsyncSession = Depends(get_db),
):
    post_data.is_published = False
    post = await post_crud.create(db, post_data, current_user.id)
    return PostResponse(
        id=post.id, title=post.title, content=post.content,
        author_id=post.author_id, author_username=current_user.username,
        author_avatar=current_user.avatar_url, image_urls=post.image_urls or [],
        preview=post.preview, is_published=post.is_published,
        published_at=post.published_at, updated_at=post.updated_at, comments_count=0,
    )


# /posts/{post_id} — ПОСЛЕДНИЙ
@router.get("/posts/{post_id}", response_model=PostResponse)
async def get_post(
    post_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user),
):
    """
    Получить пост по ID.

    [FIX, issue "OG preview и безопасный публичный доступ к посту"]
    Раньше отдавал пост по UUID без проверки is_published — гость мог
    открыть черновик по прямой ссылке. Теперь:
      - гость (current_user is None) видит только опубликованные посты;
      - автор поста и админ видят свой черновик/unpublished пост;
      - все остальные случаи unpublished → 404 (не 403, чтобы не
        подтверждать сам факт существования чужого черновика).
    """
    query = select(Post).where(Post.id == post_id).options(selectinload(Post.author))
    result = await db.execute(query)
    post = result.scalar_one_or_none()
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")

    if not post.is_published:
        is_owner_or_admin = current_user and (
            current_user.id == post.author_id or current_user.is_admin
        )
        if not is_owner_or_admin:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")

    comments = await comment_crud.get_all_by_post(db, post_id)
    return PostResponse(
        id=post.id, title=post.title, content=post.content,
        author_id=post.author_id, author_username=post.author.username,
        author_avatar=post.author.avatar_url, image_urls=post.image_urls or [],
        preview=post.preview, is_published=post.is_published,
        published_at=post.published_at, updated_at=post.updated_at,
        comments_count=len(comments),
    )


# ──────────────────────────────────────────────
# GET /share/posts/{post_id} — OG preview для краулеров соцсетей
#
# Отдельный от /posts/{post_id} эндпоинт: краулеры (Telegram, Facebook,
# X, LinkedIn, WhatsApp, Slack, Discord) не выполняют JS, клиентский SPA
# не может отдать им per-post meta. Роутинг bot User-Agent → сюда
# делается на фронте (nginx/Vite), не на бэке — вне скоупа этой задачи.
#
# Контракт зафиксирован для frontend#109:
#   200 + text/html при опубликованном посте
#   404 при draft/unpublished или несуществующем id — без утечки
#       title/preview в HTML
# ──────────────────────────────────────────────

@router.get("/share/posts/{post_id}", response_class=Response)
async def get_post_og_preview(
    post_id: UUID,
    db: AsyncSession = Depends(get_db),
):
    """
    HTML с Open Graph / Twitter Card meta для одного опубликованного поста.
    Публичный эндпоинт — доступен без авторизации, только для is_published=true.
    """
    query = select(Post).where(Post.id == post_id).options(selectinload(Post.author))
    result = await db.execute(query)
    post = result.scalar_one_or_none()

    # Draft/unpublished/несуществующий пост — 404 без утечки title/preview в теле.
    if not post or not post.is_published:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")

    image_urls = post.image_urls or []
    first_image = image_urls[0] if image_urls else None

    html_content = build_og_html(
        post_id=post.id,
        title=post.title,
        description=post.preview or "",
        frontend_url=settings.FRONTEND_URL,
        image_url=first_image,
    )
    return Response(content=html_content, media_type="text/html")


@router.put("/posts/{post_id}", response_model=PostResponse)
async def update_post(
    post_id: UUID, post_data: PostUpdate,
    current_user: User = Depends(require_current_user),
    db: AsyncSession = Depends(get_db),
):
    post = await post_crud.get_by_id(db, post_id)
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")
    # [FIX issue #47] Админ мог редактировать чужой пост — условие ошибочно
    # копировало проверку из delete_post, где исключение для админа корректно.
    # По ТЗ (раздел 7.3.4): "Администратор не может изменять чужие посты —
    # только удалять". Редактирование разрешено ТОЛЬКО автору.
    if post.author_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enough permissions")
    await post_crud.update(db, post_id, post_data)
    query = select(Post).where(Post.id == post_id).options(selectinload(Post.author))
    post = (await db.execute(query)).scalar_one()
    comments = await comment_crud.get_all_by_post(db, post_id)
    return PostResponse(
        id=post.id, title=post.title, content=post.content,
        author_id=post.author_id, author_username=post.author.username,
        author_avatar=post.author.avatar_url, image_urls=post.image_urls or [],
        preview=post.preview, is_published=post.is_published,
        published_at=post.published_at, updated_at=post.updated_at,
        comments_count=len(comments),
    )


@router.delete("/posts/{post_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_post(
    post_id: UUID,
    current_user: User = Depends(require_current_user),
    db: AsyncSession = Depends(get_db),
):
    post = await post_crud.get_by_id(db, post_id)
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")
    if post.author_id != current_user.id and not current_user.is_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enough permissions")
    await cleanup_post_storage(post.id, post.image_urls)
    await comment_crud.delete_by_post(db, post_id)
    await post_crud.delete(db, post_id)


@router.post("/posts/{post_id}/like", response_model=LikeResponse, status_code=status.HTTP_201_CREATED)
async def like_post(post_id: UUID, current_user: User = Depends(require_current_user), db: AsyncSession = Depends(get_db)):
    try:
        like = await post_crud.like_post(db, current_user.id, post_id)
    except Exception as exc:
        if "already liked" in str(exc):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Post already liked") from exc
        raise
    return LikeResponse(post_id=like.post_id, user_id=like.user_id, created_at=like.created_at)


@router.delete("/posts/{post_id}/like", status_code=status.HTTP_204_NO_CONTENT)
async def unlike_post(post_id: UUID, current_user: User = Depends(require_current_user), db: AsyncSession = Depends(get_db)):
    removed = await post_crud.unlike_post(db, current_user.id, post_id)
    if not removed:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Like not found")


@router.post("/posts/{post_id}/saved", response_model=SavedPostResponse, status_code=status.HTTP_201_CREATED)
async def save_post(post_id: UUID, current_user: User = Depends(require_current_user), db: AsyncSession = Depends(get_db)):
    result = await saved_post_crud.save_post(db, current_user.id, post_id)
    if result is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")
    if result == "already_saved":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Post already saved")
    return SavedPostResponse(post_id=result.post_id, user_id=result.user_id, created_at=result.created_at)


@router.delete("/posts/{post_id}/saved", status_code=status.HTTP_204_NO_CONTENT)
async def unsave_post(post_id: UUID, current_user: User = Depends(require_current_user), db: AsyncSession = Depends(get_db)):
    removed = await saved_post_crud.unsave_post(db, current_user.id, post_id)
    if not removed:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saved post not found")


@router.get("/posts/{post_id}/likes/count", response_model=LikesCountResponse)
async def get_likes_count(post_id: UUID, db: AsyncSession = Depends(get_db)):
    return LikesCountResponse(post_id=post_id, likes_count=await post_crud.get_likes_count(db, post_id))