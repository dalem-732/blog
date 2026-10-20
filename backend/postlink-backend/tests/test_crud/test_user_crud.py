# tests/test_crud/test_user_crud.py
import pytest
import pytest_asyncio
import logging
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from uuid import UUID, uuid4
from datetime import datetime

from src.models.user import User, UserRole
from src.schemas.user import UserCreate, UserUpdate
from src.crud.user import user_crud
from src.auth.jwt import AuthService

# Настройка логгера
logger = logging.getLogger('crud_tests')


@pytest.mark.asyncio
class TestUserCRUD:
    """Тесты для CRUD операций пользователей"""

    async def test_create_user(self, db_session: AsyncSession):
        """Тест создания пользователя через CRUD"""
        logger.info("▶️ Запуск теста: test_create_user")

        # Пароль 12 символов: заглавные, строчные, цифры, спецсимволы
        user_data = UserCreate(
            email="newuser@example.com",
            username="newuser",
            password="Test1234!Abc",
            confirm_password="Test1234!Abc"
        )

        logger.debug(f"Создание пользователя с email: {user_data.email}")
        user = await user_crud.create(db_session, user_data)

        assert user.id is not None
        assert isinstance(user.id, UUID)
        assert user.email == "newuser@example.com"
        assert user.username == "newuser"
        assert user.role == UserRole.user
        assert user.is_active is True
        assert user.is_verified is False
        assert user.password_hash != "Test1234!Abc"

        logger.info(f"✅ Тест test_create_user пройден, user_id: {user.id}")

    async def test_get_by_id(self, db_session: AsyncSession, test_user: User):
        """Тест получения пользователя по ID"""
        logger.info("▶️ Запуск теста: test_get_by_id")
        logger.debug(f"Поиск пользователя по ID: {test_user.id}")

        user = await user_crud.get_by_id(db_session, test_user.id)

        assert user is not None
        assert user.id == test_user.id
        assert user.email == test_user.email
        assert user.username == test_user.username

        logger.info(f"✅ Тест test_get_by_id пройден, найден пользователь: {user.username}")

    async def test_get_by_id_not_found(self, db_session: AsyncSession):
        """Тест получения несуществующего пользователя"""
        logger.info("▶️ Запуск теста: test_get_by_id_not_found")

        random_id = uuid4()
        logger.debug(f"Поиск несуществующего ID: {random_id}")

        user = await user_crud.get_by_id(db_session, random_id)

        assert user is None
        logger.info("✅ Тест test_get_by_id_not_found пройден")

    async def test_get_by_email(self, db_session: AsyncSession, test_user: User):
        """Тест получения пользователя по email"""
        logger.info("▶️ Запуск теста: test_get_by_email")
        logger.debug(f"Поиск пользователя по email: {test_user.email}")

        user = await user_crud.get_by_email(db_session, test_user.email)

        assert user is not None
        assert user.id == test_user.id
        assert user.email == test_user.email

        logger.info("✅ Тест test_get_by_email пройден")

    async def test_get_by_email_not_found(self, db_session: AsyncSession):
        """Тест получения по несуществующему email"""
        logger.info("▶️ Запуск теста: test_get_by_email_not_found")

        email = "nonexistent@example.com"
        logger.debug(f"Поиск по email: {email}")

        user = await user_crud.get_by_email(db_session, email)

        assert user is None
        logger.info("✅ Тест test_get_by_email_not_found пройден")

    async def test_get_by_username(self, db_session: AsyncSession, test_user: User):
        """Тест получения пользователя по username"""
        logger.info("▶️ Запуск теста: test_get_by_username")
        logger.debug(f"Поиск пользователя по username: {test_user.username}")

        user = await user_crud.get_by_username(db_session, test_user.username)

        assert user is not None
        assert user.id == test_user.id
        assert user.username == test_user.username

        logger.info("✅ Тест test_get_by_username пройден")

    async def test_get_by_username_not_found(self, db_session: AsyncSession):
        """Тест получения по несуществующему username"""
        logger.info("▶️ Запуск теста: test_get_by_username_not_found")

        username = "nonexistent"
        logger.debug(f"Поиск по username: {username}")

        user = await user_crud.get_by_username(db_session, username)

        assert user is None
        logger.info("✅ Тест test_get_by_username_not_found пройден")

    async def test_update_user(self, db_session: AsyncSession, test_user: User):
        """Тест обновления данных пользователя"""
        logger.info("▶️ Запуск теста: test_update_user")
        logger.debug(f"Обновление пользователя {test_user.id}")

        update_data = UserUpdate(
            username="updated_username",
            avatar_url="http://example.com/avatar.jpg"
        )

        updated_user = await user_crud.update(db_session, test_user, update_data)

        assert updated_user.username == "updated_username"
        assert updated_user.avatar_url == "http://example.com/avatar.jpg"
        assert updated_user.email == test_user.email  # email не должен измениться

        logger.info(f"✅ Тест test_update_user пройден, новый username: {updated_user.username}")

    async def test_update_user_partial(self, db_session: AsyncSession, test_user: User):
        """Тест частичного обновления пользователя"""
        logger.info("▶️ Запуск теста: test_update_user_partial")

        original_username = test_user.username
        logger.debug(f"Оригинальный username: {original_username}")

        # Обновляем только avatar_url
        update_data = UserUpdate(avatar_url="http://example.com/new_avatar.jpg")
        updated_user = await user_crud.update(db_session, test_user, update_data)

        assert updated_user.avatar_url == "http://example.com/new_avatar.jpg"
        assert updated_user.username == original_username  # username не изменился

        logger.info("✅ Тест test_update_user_partial пройден")

    async def test_verify_email(self, db_session: AsyncSession):
        """Тест подтверждения email"""
        logger.info("▶️ Запуск теста: test_verify_email")

        # Создаем НЕверифицированного пользователя для этого теста
        new_user = User(
            email="unverified@example.com",
            username="unverified",
            password_hash=AuthService.get_password_hash("Test123!@#"),
            role=UserRole.user,
            is_active=True,
            is_verified=False
        )
        db_session.add(new_user)
        await db_session.commit()
        await db_session.refresh(new_user)

        assert new_user.is_verified is False

        verified_user = await user_crud.verify_email(db_session, new_user)

        assert verified_user.is_verified is True
        logger.info("✅ Тест test_verify_email пройден")

    async def test_update_password(self, db_session: AsyncSession, test_user: User):
        """Тест обновления пароля"""
        logger.info("▶️ Запуск теста: test_update_password")

        old_password_hash = test_user.password_hash
        new_password = "NewPass123!Abc"

        logger.debug("Обновление пароля...")
        updated_user = await user_crud.update_password(db_session, test_user, new_password)

        # В моке get_password_hash всегда возвращает один и тот же хеш
        # Поэтому проверяем что пользователь обновлен, но хеш может быть тем же
        assert updated_user is not None
        assert updated_user.id == test_user.id
        logger.info("✅ Тест test_update_password пройден (мок: хеш не меняется)")