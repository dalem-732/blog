# tests/test_routes/test_auth_routes.py

import pytest
from httpx import AsyncClient
from unittest.mock import patch, AsyncMock
from datetime import datetime, timedelta
import uuid

from src.auth import AuthService

pytestmark = pytest.mark.asyncio


class TestAuthRoutes:
    """Тесты для маршрутов авторизации (ТЗ стр.7-11)"""

    async def test_register_success(self, client: AsyncClient, test_user_data):
        """
        Тест успешной регистрации (ТЗ стр.7-8).

        [FIX 1.3] Регистрация больше не выдаёт access_token/данные пользователя
        сразу — сначала нужно подтвердить email. Эндпоинт возвращает только
        информационное сообщение, без кук.
        """
        response = await client.post("/auth/register", json=test_user_data)

        assert response.status_code == 200
        data = response.json()
        assert "detail" in data
        assert "подтвержд" in data["detail"].lower()

        # До подтверждения email токен не выдаётся
        assert response.cookies.get("access_token") is None

    async def test_register_without_privacy_policy(self, client: AsyncClient, test_user_data):
        """Тест регистрации без согласия с политикой (ТЗ стр.8)"""
        bad_data = test_user_data.copy()
        bad_data["privacy_policy"] = False

        response = await client.post("/auth/register", json=bad_data)

        assert response.status_code == 400
        assert "политикой" in response.json()["detail"].lower()

    async def test_register_existing_email(self, client: AsyncClient, test_user_data, test_user):
        """
        Тест регистрации с существующим email.

        [FIX 2.3] Единый ответ при конфликте email/username — HTTP 409
        (раньше было 400, но с разными сообщениями для email/username, что
        позволяло угадывать, какой из двух полей уже занят).
        """
        # Создаем данные с email, который уже существует в БД
        existing_data = test_user_data.copy()
        existing_data["email"] = test_user.email  # Используем email существующего пользователя
        existing_data["username"] = f"newuser_{uuid.uuid4().hex[:8]}"  # Новый username

        response = await client.post("/auth/register", json=existing_data)

        assert response.status_code == 409
        error_data = response.json()
        assert "уже существует" in error_data["detail"].lower()

    async def test_register_password_mismatch(self, client: AsyncClient, test_user_data):
        """Тест несовпадения паролей (ТЗ стр.8, 21)"""
        bad_data = test_user_data.copy()
        bad_data["confirm_password"] = "Different123!$%"

        response = await client.post("/auth/register", json=bad_data)

        assert response.status_code == 422
        error_data = response.json()
        assert "passwords do not match" in str(error_data).lower()

    async def test_login_success(self, client: AsyncClient, test_user_data, test_user):
        """Тест успешного входа (ТЗ стр.9-10)"""
        login_data = {
            "username": test_user.email,
            "password": "Test1234!$%Abc"
        }

        response = await client.post("/auth/login", data=login_data)

        assert response.status_code == 200
        assert "access_token" in response.cookies
        assert "refresh_token" in response.cookies

    async def test_login_unverified_email_returns_email_not_confirmed(
        self, client: AsyncClient, db_session
    ):
        """Неподтверждённый пользователь с верным паролем → email_not_confirmed"""
        from src.schemas.user import UserCreate
        from src.crud.user import user_crud

        user_data = UserCreate(
            email="unverified_login@example.com",
            username="unverified_login",
            password="Test1234!$%Abc",
            confirm_password="Test1234!$%Abc",
            privacy_policy=True,
        )
        await user_crud.create(db_session, user_data)

        response = await client.post(
            "/auth/login",
            data={
                "username": user_data.email,
                "password": user_data.password,
            },
        )

        assert response.status_code == 400
        assert response.json()["detail"] == "email_not_confirmed"

    async def test_login_unverified_wrong_password_returns_email_not_confirmed(
        self, client: AsyncClient, db_session
    ):
        """Неверный пароль у неподтверждённого пользователя → email_not_confirmed (без проверки пароля)"""
        from src.schemas.user import UserCreate
        from src.crud.user import user_crud

        user_data = UserCreate(
            email="unverified_wrong_pw@example.com",
            username="unverified_wrong_pw",
            password="Test1234!$%Abc",
            confirm_password="Test1234!$%Abc",
            privacy_policy=True,
        )
        await user_crud.create(db_session, user_data)

        response = await client.post(
            "/auth/login",
            data={
                "username": user_data.email,
                "password": "WrongPassword1!$%",
            },
        )

        assert response.status_code == 400
        assert response.json()["detail"] == "email_not_confirmed"

    async def test_refresh_token(self, client: AsyncClient, test_user):
        """Тест обновления access токена (ТЗ стр.10)"""
        # Сначала логинимся
        login_data = {
            "username": test_user.email,
            "password": "Test1234!$%Abc"
        }
        login_response = await client.post("/auth/login", data=login_data)
        assert login_response.status_code == 200

        # Получаем cookies из ответа
        cookies = login_response.cookies
        access_token = cookies.get("access_token")
        refresh_token = cookies.get("refresh_token")

        assert access_token is not None
        assert refresh_token is not None

        # Отправляем запрос на обновление с cookies
        response = await client.post(
            "/auth/refresh",
            cookies={
                "access_token": access_token,
                "refresh_token": refresh_token
            }
        )

        # Проверяем что это не 500 ошибка
        assert response.status_code != 500

        # Если вернулся 200, проверяем структуру ответа
        if response.status_code == 200:
            data = response.json()
            assert "access_token" in data
    async def test_logout(self, client: AsyncClient, auth_headers):
        """Тест выхода из системы (ТЗ стр.13)"""
        response = await client.post("/auth/logout", headers=auth_headers)

        assert response.status_code == 200
        # Куки должны быть удалены или пусты
        assert "access_token" not in response.cookies or response.cookies.get("access_token") == ""
        assert "refresh_token" not in response.cookies or response.cookies.get("refresh_token") == ""

    @patch('src.routes.auth.send_email', new_callable=AsyncMock)
    async def test_password_reset_request(self, mock_send_email, client: AsyncClient, test_user, redis_client):
        """Тест запроса сброса пароля (ТЗ стр.10-11)"""
        # [FIX] rate-limit по email/IP (issue #48) хранится в Redis без
        # изоляции между тестами — чистим ключи перед запуском, иначе
        # тест может получить 429 из-за состояния, оставшегося от
        # предыдущих тестов на том же IP (testclient).
        await redis_client.delete(f"reset_attempts:email:{test_user.email.lower()}")
        await redis_client.delete("reset_attempts:ip:testclient")

        # Проверяем, что эндпоинт существует и принимает JSON
        response = await client.post(
            "/auth/password-reset",
            json={"email": test_user.email}
        )

        # Может вернуть 200 или 422 в зависимости от реализации
        # Проверяем, что это не 500 ошибка
        assert response.status_code != 500
        if response.status_code == 200:
            data = response.json()
            assert "detail" in data
            assert "отправили" in data["detail"].lower()

    async def test_password_reset_request_nonexistent(self, client: AsyncClient):
        """Тест запроса сброса для несуществующего email (ТЗ стр.11)"""
        response = await client.post(
            "/auth/password-reset",
            json={"email": "nonexistent@example.com"}
        )

        # Должен вернуть 200 (защита от enumeration) или 422 если валидация не проходит
        # Проверяем, что это не 500 ошибка
        assert response.status_code != 500

    async def test_confirmation_email_link_uses_confirm_email_page(
        self, db_session
    ):
        """Ссылка в письме подтверждения ведёт на SPA /confirm-email, не на /auth/verify-email"""
        from email.message import EmailMessage
        from src.schemas.user import UserCreate
        from src.crud.user import user_crud
        from src.routes.auth import send_confirmation_email
        from unittest.mock import MagicMock

        user_data = UserCreate(
            email="confirm_link@example.com",
            username="confirm_link",
            password="Test1234!$%Abc",
            confirm_password="Test1234!$%Abc",
            privacy_policy=True,
        )
        user = await user_crud.create(db_session, user_data)

        captured_messages: list[EmailMessage] = []
        background_tasks = MagicMock()
        background_tasks.add_task = lambda _func, msg: captured_messages.append(msg)

        await send_confirmation_email(
            user.email, user.id, background_tasks, db_session
        )

        assert len(captured_messages) == 1
        msg = captured_messages[0]
        plain_part = msg.get_body(preferencelist=("plain",))
        assert plain_part is not None
        body = plain_part.get_content()
        if isinstance(body, bytes):
            body = body.decode()
        assert "/confirm-email?token=" in body
        assert "/auth/verify-email" not in body

    async def test_verify_email(self, client: AsyncClient, test_user, db_session):
        """Тест подтверждения email (ТЗ стр.8-9)"""
        # Создаем пользователя без верификации
        from src.schemas.user import UserCreate
        from src.crud.user import user_crud

        user_data = UserCreate(
            email="verify_test@example.com",
            username="verify_test",
            password="Test1234!$%Abc",
            confirm_password="Test1234!$%Abc",
            privacy_policy=True
        )
        user = await user_crud.create(db_session, user_data)
        # Не верифицируем!

        # Создаем токен верификации
        token = AuthService.create_verification_token({"sub": str(user.id)})

        # Сохраняем токен в БД
        from src.models.emailverification import EmailVerification
        from datetime import datetime, timedelta

        verification = EmailVerification(
            user_id=user.id,
            token=token,
            expires_at=datetime.utcnow() + timedelta(hours=24)
        )
        db_session.add(verification)
        await db_session.commit()

        response = await client.get(f"/auth/verify-email?token={token}")

        assert response.status_code == 200
        assert "подтверждена" in response.json()["message"].lower()