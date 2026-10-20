# src/routes/user.py
from fastapi import Depends, HTTPException, status, APIRouter, UploadFile, File, Response, Request
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID
from typing import List, Optional
import logging

from src.schemas.user import (
    UserUpdate,
    UserResponse,
    PasswordChange,
    AccountDeletionRequest,
    SetPasswordForSocialUser,
)
from src.routes.auth import set_password_for_social_user
from src.schemas.post import (
    PostResponse, PostListPageResponse,
    PostFilterParams, DraftFilterParams,
)
from src.core.database import get_db
from src.auth.account_deletion_guard import (
    check_deletion_brute_force,
    clear_deletion_attempts,
    record_deletion_failed_attempt,
)
from src.services.user_data_cleanup import cleanup_user_account_data
from src.crud.user import user_crud
from src.crud.post import post_crud, VALID_SORTS_FEED, VALID_SORTS_DRAFTS, SORT_NEWEST
from src.crud.saved_post import saved_post_crud
from src.models.user import User
from src.auth.dependencies import get_current_user, require_current_user
from src.auth.jwt import AuthService
from src.routes.posts import build_post_list_responses
from src.schemas.validators import password_contains_user_email
from src.services.profile_sync import sync_profile_to_chats

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("/users/me", response_model=UserResponse)
async def get_current_user_info(current_user: User = Depends(require_current_user)):
    """Профиль текущего пользователя."""
    return current_user


@router.put("/users/me", response_model=UserResponse)
async def update_current_user(
    user_data: UserUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_current_user),
):
    username_changed = bool(
        user_data.username and user_data.username != current_user.username
    )
    if username_changed:
        existing = await user_crud.get_by_username(db, user_data.username)
        if existing:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username already taken")
    updated_user = await user_crud.update(db, current_user, user_data)

    # [issue #135] Синхронизируем ник в Live-чате: снимки в Redis
    # обновляются во всех сообщениях пользователя + рассылка WS-события
    # profile_updated подключённым клиентам этих чатов.
    if username_changed:
        await sync_profile_to_chats(db, updated_user)

    return updated_user


@router.get("/users/me/posts", response_model=PostListPageResponse)
async def get_my_posts(
    # [FIX] Depends(PostFilterParams) — FastAPI собирает query-параметры
    # и валидирует ДО входа в handler. ValidationError из @model_validator
    # (published_from > published_to) конвертируется в 422, не в 500.
    params: PostFilterParams = Depends(),
    current_user: User = Depends(require_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Опубликованные посты текущего пользователя.
    Поддерживает search, sort, popular, published_from/to.
    """
    # [FIX] Явный вызов validate_or_raise() — обходит баг FastAPI (issue #4974),
    # где @model_validator внутри Depends()-модели даёт 500 вместо 422.
    params.validate_or_raise()
    # [FIX] Было VALID_SORTS_DRAFTS (copy-paste) — это эндпоинт постов,
    # а не черновиков. Наборы значений совпадают, но семантически неверно.
    sort = params.sort if params.sort in VALID_SORTS_FEED else SORT_NEWEST

    posts, total = await post_crud.get_paginated(
        db,
        skip=params.skip,
        limit=params.limit,
        is_published=True,
        author_id=current_user.id,
        search=params.search,
        sort=sort,
        sort_order=params.order,
        popular=params.popular,
        published_from=params.published_from,
        published_to=params.published_to,
    )
    saved_post_ids = await saved_post_crud.get_saved_post_ids(db, current_user.id)
    items = await build_post_list_responses(
        db, posts, current_user=current_user, saved_post_ids=saved_post_ids
    )
    return PostListPageResponse(items=items, total=total)


@router.get("/users/me/drafts", response_model=PostListPageResponse)
async def get_my_drafts(
    # [FIX] Depends(DraftFilterParams) — та же причина.
    params: DraftFilterParams = Depends(),
    current_user: User = Depends(require_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Черновики текущего пользователя.
    newest/oldest сортируют по updated_at.
    Диапазон дат — updated_from / updated_to по updated_at.
    """
    # [FIX] Явный вызов validate_or_raise() — см. комментарий в get_my_posts.
    params.validate_or_raise()
    sort = params.sort if params.sort in VALID_SORTS_DRAFTS else SORT_NEWEST

    posts, total = await post_crud.get_paginated_drafts(
        db,
        current_user.id,
        skip=params.skip,
        limit=params.limit,
        search=params.search,
        sort=sort,
        sort_order=params.order,
        popular=params.popular,
        updated_from=params.updated_from,
        updated_to=params.updated_to,
    )
    saved_post_ids = await saved_post_crud.get_saved_post_ids(db, current_user.id)
    items = await build_post_list_responses(
        db, posts, current_user=current_user, saved_post_ids=saved_post_ids
    )
    return PostListPageResponse(items=items, total=total)


@router.post("/users/me/avatar", response_model=UserResponse)
async def upload_avatar(
    file: UploadFile = File(...),
    current_user: User = Depends(require_current_user),
    db: AsyncSession = Depends(get_db),
):
    contents = await file.read()
    if len(contents) > 300 * 1024:
        raise HTTPException(status_code=400, detail="Файл слишком большой. Максимальный размер — 300 КБ.")
    if file.content_type not in ["image/jpeg", "image/png", "image/webp"]:
        raise HTTPException(status_code=400, detail="Неверный формат. Поддерживаются только JPG, PNG и WEBP.")
    await file.seek(0)
    try:
        await current_user.upload_avatar(file)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Не удалось загрузить аватар: {str(e)}")
    if not current_user.avatar_url:
        raise HTTPException(status_code=500, detail="Не удалось сохранить аватар.")
    updated_user = await user_crud.update_avatar(db, current_user, current_user.avatar_url)

    # [issue #135] Синхронизируем аватар в Live-чате аналогично username.
    await sync_profile_to_chats(db, updated_user)

    return updated_user


@router.put("/users/me/password")
async def change_password(
    password_data: PasswordChange,
    current_user: User = Depends(require_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not AuthService.verify_password(password_data.current_password, current_user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Неверный текущий пароль")
    if password_data.new_password != password_data.confirm_password:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Новый пароль и подтверждение не совпадают")
    if password_data.current_password == password_data.new_password:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Новый пароль должен отличаться от текущего")
    if password_contains_user_email(password_data.new_password, current_user.email):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password cannot contain your email",
        )
    await user_crud.update_password(db, current_user, password_data.new_password)
    return {"detail": "Пароль успешно изменён"}


@router.put("/users/me/set-password")
async def set_password_for_current_social_user(
    data: SetPasswordForSocialUser,
    current_user: User = Depends(require_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Алиас POST /auth/set-password под запрос фронта (backend#60):
    PUT /users/me/set-password после входа через Яндекс/VK.
    Логика та же: без current_password; 409 если пароль уже есть.
    """
    return await set_password_for_social_user(data, current_user, db)


@router.post("/users/me/deletion", status_code=status.HTTP_204_NO_CONTENT)
async def delete_current_user_account(
    deletion_data: AccountDeletionRequest,
    request: Request,
    response: Response,
    current_user: User = Depends(require_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Удалить собственный аккаунт (ТЗ, раздел про управление аккаунтом).

    Требует подтверждения текущим паролем. Для social-only пользователей
    (has_password == False, вошли только через Яндекс/VK, пароль не задан —
    см. issue #41) пароль подтвердить нельзя: AuthService.verify_password
    падает исключением на password_hash=None, а не просто возвращает False.
    Поэтому для них отдаём 400 с понятной причиной вместо 500 и просим
    сначала задать пароль через POST /auth/set-password.
    """
    client_ip = request.client.host if request.client else "unknown"
    user_id = str(current_user.id)

    await check_deletion_brute_force(user_id, client_ip)

    if not current_user.has_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Для удаления аккаунта сначала задайте пароль в настройках "
                   "(вы вошли через социальную сеть и пароль ещё не установлен)",
        )

    if not AuthService.verify_password(deletion_data.current_password, current_user.password_hash):
        await record_deletion_failed_attempt(user_id, client_ip)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Неверный текущий пароль")

    await clear_deletion_attempts(user_id, client_ip)
    await cleanup_user_account_data(db, current_user)
    await user_crud.delete(db, current_user)
    response.delete_cookie(key="access_token")
    response.delete_cookie(key="refresh_token")


@router.get("/users/{user_id}", response_model=UserResponse)
async def get_user(user_id: UUID, db: AsyncSession = Depends(get_db)):
    user = await user_crud.get_by_id(db, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    return user


@router.get("/users/{user_id}/posts", response_model=List[PostResponse])
async def get_user_posts(user_id: UUID, db: AsyncSession = Depends(get_db)):
    user = await user_crud.get_by_id(db, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    return await post_crud.get_posts_by_user_id(db, user_id)
