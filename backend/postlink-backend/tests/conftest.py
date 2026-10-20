import os
# Устанавливаем специальную переменную для тестов
os.environ["POSTLINK_TESTING"] = "1"

import pytest
import asyncio
from typing import AsyncGenerator, Dict, Any, Generator
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine, async_sessionmaker
from sqlalchemy import text
from sqlalchemy.dialects.postgresql import ENUM
from redis.asyncio import Redis
from minio import Minio
import uuid
from datetime import datetime
import io
from fastapi import UploadFile
from unittest.mock import AsyncMock, MagicMock
import json

from src.main import app
from src.core.database import Base, get_db
from src.core.redis import get_redis
from src.core.config import settings
from src.models.user import User, UserRole
from src.models.post import Post
from src.models.comment import Comment
from src.models.login_history import LoginHistory
from src.auth.jwt import AuthService
from src.crud.user import user_crud
from src.crud.post import post_crud
from src.schemas.user import UserCreate
from src.schemas.post import PostCreate
from src.schemas.comment import CommentCreate

# ===========================================================================
# ТЕСТОВЫЕ URL
# ===========================================================================
TEST_DATABASE_URL = "postgresql+asyncpg://postgres:password@postgres-test:5432/postlink_test"
TEST_REDIS_URL = "redis://redis-test:6379/0"
TEST_MINIO_ENDPOINT = "minio-test:9000"

USERROLE_ENUM = ENUM(UserRole, name="userrole", create_type=True)


async def _reset_test_database(connection) -> None:
    await connection.run_sync(Base.metadata.drop_all)
    await connection.execute(text("DROP TYPE IF EXISTS userrole"))
    await connection.run_sync(lambda sync_conn: USERROLE_ENUM.create(sync_conn, checkfirst=True))
    await connection.run_sync(Base.metadata.create_all)


# ===========================================================================
# ФИКСТУРЫ ДЛЯ БАЗЫ ДАННЫХ
# ===========================================================================

@pytest.fixture(scope="session")
def event_loop() -> Generator:
    """
    Создает event loop для сессии тестов.
    Нужен для работы асинхронных тестов.
    """
    loop = asyncio.get_event_loop_policy().new_event_loop()
    yield loop
    loop.close()


@pytest.fixture(scope="session")
async def engine():
    """
    Создает движок БД для тестов.
    Использует отдельную тестовую БД (postgres-test).
    """
    engine = create_async_engine(TEST_DATABASE_URL, echo=False)

    async with engine.begin() as conn:
        await _reset_test_database(conn)

    yield engine

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.execute(text("DROP TYPE IF EXISTS userrole"))
    await engine.dispose()


@pytest.fixture
async def db_session(engine) -> AsyncGenerator[AsyncSession, None]:
    """
    Создает сессию БД для теста.
    Каждый тест получает чистую сессию.
    """
    async_session = async_sessionmaker(engine, expire_on_commit=False)
    async with async_session() as session:
        # Очищаем все таблицы перед тестом
        for table in reversed(Base.metadata.sorted_tables):
            await session.execute(text(f"TRUNCATE {table.name} CASCADE"))
        await session.commit()

        yield session

        await session.rollback()
        await session.close()


# ===========================================================================
# ФИКСТУРЫ ДЛЯ HTTP КЛИЕНТА
# ===========================================================================

@pytest.fixture
async def client(db_session) -> AsyncGenerator[AsyncClient, None]:
    """
    Создает тестовый HTTP клиент.
    Переопределяет зависимость get_db на тестовую сессию.
    """

    async def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db

    async with AsyncClient(app=app, base_url="http://test") as ac:
        yield ac

    app.dependency_overrides.clear()


# ===========================================================================
# ФИКСТУРЫ ДЛЯ REDIS
# ===========================================================================

@pytest.fixture
async def redis_client() -> AsyncGenerator[Redis, None]:
    """
    Создает тестовый Redis клиент.
    Использует отдельный тестовый Redis (redis-test).
    """
    redis = Redis.from_url(TEST_REDIS_URL, decode_responses=True)
    try:
        await redis.ping()
        await redis.flushdb()
        yield redis
        await redis.flushdb()
    finally:
        await redis.aclose()  # используем aclose() вместо close()


# ===========================================================================
# ФИКСТУРЫ ДЛЯ MINIO
# ===========================================================================

@pytest.fixture
def minio_client():
    """
    Создает тестовый MinIO клиент.
    Использует отдельный тестовый MinIO (minio-test).
    """
    client = Minio(
        TEST_MINIO_ENDPOINT,
        access_key="minioadmin",
        secret_key="minioadmin123",
        secure=False
    )

    # Создаем уникальный бакет для тестов
    bucket_name = f"test-bucket-{uuid.uuid4().hex[:8]}"
    if not client.bucket_exists(bucket_name):
        client.make_bucket(bucket_name)

    yield client, bucket_name

    # Чистим после тестов
    try:
        objects = client.list_objects(bucket_name)
        for obj in objects:
            client.remove_object(bucket_name, obj.object_name)
        client.remove_bucket(bucket_name)
    except Exception:
        pass


# ===========================================================================
# ФИКСТУРЫ ДЛЯ ТЕСТОВЫХ ДАННЫХ
# ===========================================================================

@pytest.fixture
def test_user_data() -> Dict[str, Any]:
    """
    Данные для тестового пользователя.
    ТЗ стр.20-21: пароль 12+ символов, содержит заглавную, строчную, цифру,
    спецсимвол. Запрещены: ' " \ / ; -- # < > & @
    """
    return {
        "email": f"test_{uuid.uuid4().hex[:8]}@example.com",
        "username": f"testuser_{uuid.uuid4().hex[:8]}",
        # Используем разрешенные спецсимволы: ! $ %
        "password": "Test1234!$%Abc",  # 12 символов, есть ! $ %
        "confirm_password": "Test1234!$%Abc",
        "privacy_policy": True
    }


@pytest.fixture
async def test_user(db_session: AsyncSession) -> User:
    """
    Создает тестового пользователя в БД.
    Пользователь верифицирован (is_verified=True).
    """
    from src.crud.user import user_crud
    from src.schemas.user import UserCreate

    user_data = UserCreate(
        email=f"existing_{uuid.uuid4().hex[:8]}@example.com",
        username=f"existing_{uuid.uuid4().hex[:8]}",
        password="Test1234!$%Abc",
        confirm_password="Test1234!$%Abc",
        privacy_policy=True
    )
    user = await user_crud.create(db_session, user_data)
    user.is_verified = True
    await db_session.commit()
    await db_session.refresh(user)
    return user


@pytest.fixture
async def test_admin(db_session: AsyncSession) -> User:
    """
    Создает тестового администратора в БД.
    Администратор верифицирован и имеет роль admin.
    """
    from src.crud.user import user_crud
    from src.schemas.user import UserCreate

    admin_data = UserCreate(
        email=f"admin_{uuid.uuid4().hex[:8]}@example.com",
        username=f"admin_{uuid.uuid4().hex[:8]}",
        password="Admin123!$%Abc",
        confirm_password="Admin123!$%Abc",
        privacy_policy=True
    )
    admin = await user_crud.create(db_session, admin_data)
    admin.is_verified = True
    admin.role = UserRole.admin
    await db_session.commit()
    await db_session.refresh(admin)
    return admin


@pytest.fixture
async def test_post(db_session: AsyncSession, test_user: User) -> Post:
    """
    Создает тестовый пост в БД.
    Пост создается от имени test_user.
    """
    from src.crud.post import post_crud
    from src.schemas.post import PostCreate

    post_data = PostCreate(
        title=f"Test Post {uuid.uuid4().hex[:8]}",
        content="This is a test post content. " * 10
    )
    post = await post_crud.create(db_session, post_data, test_user.id)
    return post


@pytest.fixture
async def test_comment(db_session: AsyncSession, test_post: Post, test_user: User) -> Comment:
    """
    Создает тестовый комментарий в БД.
    Комментарий привязан к test_post и создан test_user.
    """
    from src.crud.comment import comment_crud
    from src.schemas.comment import CommentCreate

    comment_data = CommentCreate(
        post_id=test_post.id,
        user_id=test_user.id,
        redis_message_id=f"msg_{uuid.uuid4()}"
    )
    comment = await comment_crud.create(db_session, comment_data)
    return comment


@pytest.fixture
def test_post_data() -> Dict[str, Any]:
    """
    Данные для создания поста.
    Заголовок и контент соответствуют требованиям ТЗ.
    """
    return {
        "title": f"New Test Post {uuid.uuid4().hex[:8]}",
        "content": "This is a new test post content. " * 10
    }


# ===========================================================================
# ФИКСТУРЫ ДЛЯ АВТОРИЗАЦИИ
# ===========================================================================

@pytest.fixture
async def auth_headers(client: AsyncClient, test_user: User) -> Dict[str, str]:
    """
    Создает заголовки с авторизацией через реальный логин.
    Возвращает заголовки в двух форматах:
    - Cookie: для cookie-based аутентификации
    - Authorization: для Bearer token аутентификации
    """
    login_data = {
        "username": test_user.email,
        "password": "Test1234!$%Abc"
    }
    response = await client.post("/auth/login", data=login_data)
    assert response.status_code == 200, f"Login failed: {response.text}"

    # Получаем токен из cookies
    cookies = response.cookies
    access_token = cookies.get("access_token")
    assert access_token is not None, "No access_token in cookies"

    # Возвращаем в двух форматах для разных типов аутентификации
    return {
        "Cookie": f"access_token={access_token}",
        "Authorization": f"Bearer {access_token}"
    }


@pytest.fixture
async def admin_headers(client: AsyncClient, test_admin: User) -> Dict[str, str]:
    """
    Создает заголовки с админской авторизацией через реальный логин.
    Возвращает заголовки в двух форматах:
    - Cookie: для cookie-based аутентификации
    - Authorization: для Bearer token аутентификации
    """
    login_data = {
        "username": test_admin.email,
        "password": "Admin123!$%Abc"
    }
    response = await client.post("/auth/login", data=login_data)
    assert response.status_code == 200, f"Admin login failed: {response.text}"

    cookies = response.cookies
    access_token = cookies.get("access_token")
    assert access_token is not None, "No access_token in cookies"

    return {
        "Cookie": f"access_token={access_token}",
        "Authorization": f"Bearer {access_token}"
    }


# ===========================================================================
# ФИКСТУРЫ ДЛЯ МОК-ФАЙЛОВ
# ===========================================================================

def _make_valid_jpeg_bytes() -> bytes:
    """Мини-JPEG 10x10 — нужен настоящий, а не произвольный, контент:
    clean_image_metadata (EXIF-стрип) определяет формат по сигнатуре байт
    через python-magic и откажет любому не-изображению."""
    from PIL import Image
    buf = io.BytesIO()
    Image.new("RGB", (10, 10), color=(200, 50, 50)).save(buf, format="JPEG")
    return buf.getvalue()


@pytest.fixture
def mock_upload_file():
    """
    Создает мок файла для тестирования загрузки.
    Имитирует UploadFile из FastAPI.
    """
    file_content = _make_valid_jpeg_bytes()

    mock_file = MagicMock(spec=UploadFile)
    mock_file.filename = "test.jpg"
    mock_file.content_type = "image/jpeg"
    mock_file.file = io.BytesIO(file_content)
    mock_file.id = "test-file-id-123"

    async def mock_read():
        return file_content

    async def mock_seek(pos):
        mock_file.file.seek(pos)

    mock_file.read = mock_read
    mock_file.seek = mock_seek

    return mock_file


@pytest.fixture
def mock_large_file():
    """
    Создает мок слишком большого файла (>500KB) для тестирования валидации.
    """
    file_content = b"x" * (600 * 1024)  # 600KB

    mock_file = MagicMock(spec=UploadFile)
    mock_file.filename = "large.jpg"
    mock_file.content_type = "image/jpeg"
    mock_file.file = io.BytesIO(file_content)
    mock_file.id = "large-file-id-123"

    async def mock_read():
        return file_content

    async def mock_seek(pos):
        mock_file.file.seek(pos)

    mock_file.read = mock_read
    mock_file.seek = mock_seek

    return mock_file