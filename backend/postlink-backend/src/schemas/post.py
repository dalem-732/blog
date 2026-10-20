# src/schemas/post.py
from pydantic import BaseModel, Field, field_validator
from typing import Optional, List
from uuid import UUID
from datetime import datetime, date

from src.utils.html_sanitize import sanitize_post_content, validate_post_title


class PostBase(BaseModel):
    title: str = Field(..., min_length=3, max_length=50)
    content: str = Field(..., min_length=50, max_length=5000)


class PostCreate(PostBase):
    image_urls: Optional[List[str]] = None
    is_published: Optional[bool] = True

    @field_validator("title")
    @classmethod
    def validate_title(cls, v: str) -> str:
        return validate_post_title(v)

    @field_validator("content")
    @classmethod
    def sanitize_content(cls, v: str) -> str:
        return sanitize_post_content(v)


class PostUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=3, max_length=50)
    content: Optional[str] = Field(None, min_length=50, max_length=5000)
    image_urls: Optional[List[str]] = None
    is_published: Optional[bool] = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        return validate_post_title(v)

    @field_validator("content")
    @classmethod
    def validate_content_length(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        return sanitize_post_content(v)


class PostResponse(PostBase):
    id: UUID
    author_id: UUID
    author_username: str
    author_avatar: Optional[str] = None
    image_urls: List[str] = []
    preview: Optional[str] = None
    is_published: bool
    published_at: datetime
    updated_at: Optional[datetime] = None
    comments_count: int = 0

    model_config = {"from_attributes": True}


class PostListResponse(BaseModel):
    """Элемент любого list-эндпоинта постов."""
    id: UUID
    title: str
    preview: str
    author_username: str
    author_avatar: Optional[str] = None
    published_at: datetime
    comments_count: int = 0
    likes_count: int = 0
    saves_count: int = 0          # [NEW] количество сохранений
    is_liked: bool = False
    is_saved: bool = False
    image_urls: List[str] = []

    model_config = {"from_attributes": True}


class PostListPageResponse(BaseModel):
    """Пагинированный ответ для всех list-эндпоинтов."""
    items: List[PostListResponse]
    total: int


# ──────────────────────────────────────────────
# ──────────────────────────────────────────────
# Query-параметры фильтрации — общие для всех эндпоинтов
#
# [FIX] Используются как FastAPI query-модели через Depends().
# Поля объявлены с fastapi.Query() внутри Pydantic-модели —
# FastAPI сам вызывает модель, ValidationError автоматически
# конвертируется в HTTP 422 (RequestValidationError), а не в 500.
# Раньше модель создавалась вручную внутри handler'а — ValueError
# из @model_validator не перехватывался FastAPI и падал как 500.
# ──────────────────────────────────────────────

from fastapi import Query as FastAPIQuery, HTTPException, status

_VALID_SORT_ORDERS = frozenset({"asc", "desc"})


def _validate_sort_order(order: Optional[str]) -> None:
    if order is not None and order not in _VALID_SORT_ORDERS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="order must be asc or desc",
        )


class PostFilterParams(BaseModel):
    """
    Общий набор фильтров для GET /posts, GET /users/me/posts.
    Подключается через Depends(PostFilterParams) в роуте.

    [FIX] Валидация диапазона дат вынесена из @model_validator в отдельный
    метод validate_or_raise(), вызываемый явно внутри роута.

    Причина: это открытый баг FastAPI (issue #4974, обсуждения #8958, #10454) —
    когда Pydantic-модель используется как query-параметр через Depends(),
    а @model_validator/@root_validator поднимает ValueError, ошибка возникает
    на этапе dependency resolution, ВНЕ зоны перехвата стандартного
    RequestValidationError handler'а. Результат — HTTP 500 с traceback,
    а не ожидаемый 422. Простая field-валидация (ge=, le=, max_length=)
    работает нормально и через 422; проблема именно с кросс-полевой
    валидацией уровня модели.
    """
    skip: int = FastAPIQuery(0, ge=0)
    limit: int = FastAPIQuery(20, ge=1, le=100)
    search: Optional[str] = FastAPIQuery(None, max_length=200)
    sort: Optional[str] = FastAPIQuery("newest")
    order: Optional[str] = FastAPIQuery(None, description="Sort direction: asc or desc")
    popular: bool = FastAPIQuery(False)
    published_from: Optional[date] = FastAPIQuery(None, description="YYYY-MM-DD")
    published_to: Optional[date] = FastAPIQuery(None, description="YYYY-MM-DD")

    def validate_or_raise(self) -> "PostFilterParams":
        """Вызывать явно в роуте сразу после Depends(). Бросает HTTPException(422)."""
        _validate_sort_order(self.order)
        if (
            self.published_from is not None
            and self.published_to is not None
            and self.published_from > self.published_to
        ):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="published_from must be <= published_to",
            )
        return self


class DraftFilterParams(BaseModel):
    """
    Фильтры для GET /users/me/drafts.
    newest/oldest сортируют по updated_at; диапазон дат тоже по updated_at.
    Подключается через Depends(DraftFilterParams) в роуте.

    [FIX] См. docstring PostFilterParams — та же причина выноса валидации
    из @model_validator в явный вызов validate_or_raise().
    """
    skip: int = FastAPIQuery(0, ge=0)
    limit: int = FastAPIQuery(20, ge=1, le=100)
    search: Optional[str] = FastAPIQuery(None, max_length=200)
    sort: Optional[str] = FastAPIQuery("newest")
    order: Optional[str] = FastAPIQuery(None, description="Sort direction: asc or desc")
    popular: bool = FastAPIQuery(False)
    updated_from: Optional[date] = FastAPIQuery(None, description="YYYY-MM-DD")
    updated_to: Optional[date] = FastAPIQuery(None, description="YYYY-MM-DD")

    def validate_or_raise(self) -> "DraftFilterParams":
        """Вызывать явно в роуте сразу после Depends(). Бросает HTTPException(422)."""
        _validate_sort_order(self.order)
        if (
            self.updated_from is not None
            and self.updated_to is not None
            and self.updated_from > self.updated_to
        ):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="updated_from must be <= updated_to",
            )
        return self


class SavedFilterParams(BaseModel):
    """
    Фильтры для GET /posts/saved.
    Default sort — saved_at DESC.
    Подключается через Depends(SavedFilterParams) в роуте.

    [FIX] См. docstring PostFilterParams — та же причина выноса валидации
    из @model_validator в явный вызов validate_or_raise().
    """
    skip: int = FastAPIQuery(0, ge=0)
    limit: int = FastAPIQuery(20, ge=1, le=100)
    search: Optional[str] = FastAPIQuery(None, max_length=200)
    sort: Optional[str] = FastAPIQuery("saved_at")
    order: Optional[str] = FastAPIQuery(None, description="Sort direction: asc or desc")
    popular: bool = FastAPIQuery(False)
    published_from: Optional[date] = FastAPIQuery(None, description="YYYY-MM-DD")
    published_to: Optional[date] = FastAPIQuery(None, description="YYYY-MM-DD")

    def validate_or_raise(self) -> "SavedFilterParams":
        """Вызывать явно в роуте сразу после Depends(). Бросает HTTPException(422)."""
        _validate_sort_order(self.order)
        if (
            self.published_from is not None
            and self.published_to is not None
            and self.published_from > self.published_to
        ):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="published_from must be <= published_to",
            )
        return self
