import pytest
from httpx import AsyncClient
from unittest.mock import patch

pytestmark = pytest.mark.asyncio


class TestUserRoutes:
    """Тесты для маршрутов пользователей (ТЗ стр.11-13)"""

    async def test_get_current_user_profile(
            self,
            client: AsyncClient,
            auth_headers,
            test_user
    ):
        """Тест получения профиля текущего пользователя"""
        response = await client.get("/users/me", headers=auth_headers)

        assert response.status_code == 200
        data = response.json()
        assert data["id"] == str(test_user.id)
        assert data["email"] == test_user.email
        assert data["username"] == test_user.username

    async def test_get_current_user_unauthorized(self, client: AsyncClient):
        """Тест получения профиля без авторизации"""
        response = await client.get("/users/me")

        assert response.status_code == 401

    async def test_update_user_profile(
            self,
            client: AsyncClient,
            auth_headers,
            test_user
    ):
        """Тест обновления профиля (ТЗ стр.12)"""
        update_data = {
            "username": "newusername"
        }

        response = await client.put("/users/me", json=update_data, headers=auth_headers)

        assert response.status_code == 200
        data = response.json()
        assert data["username"] == "newusername"
        assert data["email"] == test_user.email  # email не должен меняться

    async def test_update_user_duplicate_username(
            self,
            client: AsyncClient,
            auth_headers,
            test_user,
            test_admin
    ):
        """Тест обновления на существующий username"""
        update_data = {
            "username": test_admin.username  # username админа
        }

        response = await client.put("/users/me", json=update_data, headers=auth_headers)

        assert response.status_code == 409
        assert "already taken" in response.json()["detail"].lower()

    async def test_get_user_by_id(self, client: AsyncClient, test_user, test_admin):
        """Тест получения пользователя по ID"""
        response = await client.get(f"/users/{test_admin.id}")

        assert response.status_code == 200
        data = response.json()
        assert data["id"] == str(test_admin.id)
        assert data["username"] == test_admin.username

    async def test_get_user_not_found(self, client: AsyncClient):
        """Тест получения несуществующего пользователя"""
        fake_id = "00000000-0000-0000-0000-000000000000"
        response = await client.get(f"/users/{fake_id}")

        assert response.status_code == 404

    async def test_upload_avatar_success(
            self,
            client: AsyncClient,
            auth_headers,
            mock_upload_file,
            db_session
    ):
        """Тест успешной загрузки аватарки (ТЗ стр.12, 28-29)"""
        # [FIX] models.user делает `from src.core.minio_client import
        # upload_files_to_minio` — имя привязывается в модуль user при
        # импорте. Патч по src.core.minio_client.upload_files_to_minio
        # не подменяет уже привязанное имя в src.models.user, поэтому
        # реально вызывался настоящий upload_files_to_minio с фейковыми
        # байтами файла и падал на clean_image_metadata → 500.
        with patch('src.models.user.upload_files_to_minio') as mock_upload:
            mock_upload.return_value = ["http://minio/avatars/test.jpg"]

            # Сбрасываем позицию файла
            await mock_upload_file.seek(0)

            # Читаем файл для отправки
            content = await mock_upload_file.read()
            files = {"file": ("test.jpg", content, "image/jpeg")}

            response = await client.post(
                "/users/me/avatar",
                files=files,
                headers=auth_headers
            )

            assert response.status_code == 200
            data = response.json()
            assert "avatar_url" in data

    async def test_upload_avatar_too_large(
            self,
            client: AsyncClient,
            auth_headers,
            mock_large_file
    ):
        """Тест загрузки слишком большого файла (>300KB) (ТЗ стр.12, 28-29)"""
        files = {"file": ("large.jpg", mock_large_file.file, "image/jpeg")}
        response = await client.post(
            "/users/me/avatar",
            files=files,
            headers=auth_headers
        )

        assert response.status_code == 400
        assert "слишком большой" in response.json()["detail"].lower()

    async def test_upload_avatar_wrong_format(
            self,
            client: AsyncClient,
            auth_headers
    ):
        """Тест загрузки файла неправильного формата (ТЗ стр.28-29)"""
        file_content = b"fake text content"
        files = {"file": ("test.txt", file_content, "text/plain")}

        response = await client.post(
            "/users/me/avatar",
            files=files,
            headers=auth_headers
        )

        assert response.status_code == 400
        assert "формат" in response.json()["detail"].lower()

    async def test_change_password_rejects_email_local_part(
            self,
            client: AsyncClient,
            auth_headers,
            test_user,
    ):
        """ТЗ п. 8.1: новый пароль не должен содержать local-part email пользователя."""
        local_part = test_user.email.split("@", 1)[0]
        new_password = f"Ab1!${local_part}Xyz"

        response = await client.put(
            "/users/me/password",
            json={
                "current_password": "Test1234!$%Abc",
                "new_password": new_password,
                "confirm_password": new_password,
            },
            headers=auth_headers,
        )

        assert response.status_code == 400
        assert response.json()["detail"] == "Password cannot contain your email"

    async def test_change_password_accepts_valid_password(
            self,
            client: AsyncClient,
            auth_headers,
            test_user,
    ):
        new_password = "Other1234!$%Xy"

        response = await client.put(
            "/users/me/password",
            json={
                "current_password": "Test1234!$%Abc",
                "new_password": new_password,
                "confirm_password": new_password,
            },
            headers=auth_headers,
        )

        assert response.status_code == 200
        assert "detail" in response.json()

        login_response = await client.post(
            "/auth/login",
            data={"username": test_user.email, "password": new_password},
        )
        assert login_response.status_code == 200