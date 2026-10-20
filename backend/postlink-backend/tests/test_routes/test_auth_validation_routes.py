"""Regression tests for issue #120 — email domain ≤159, password 12–100 (TZ п. 8.1, 8.2)."""
import pytest
from httpx import AsyncClient

pytestmark = pytest.mark.asyncio

VALID_PASSWORD = "Test1234!$%Abc"


def _mk_domain(total: int) -> str:
    labels: list[str] = []
    rem = total
    while rem > 0:
        lab = min(63, rem)
        labels.append("a" * lab)
        rem -= lab
        if rem > 0:
            rem -= 1
    return ".".join(labels)


def _register_payload(email: str, password: str = VALID_PASSWORD) -> dict:
    return {
        "email": email,
        "username": "valid_user_120",
        "password": password,
        "confirm_password": password,
        "privacy_policy": True,
    }


class TestAuthValidationRoutes:
    async def test_register_rejects_domain_longer_than_159(self, client: AsyncClient):
        response = await client.post(
            "/auth/register",
            json=_register_payload(f"u@{_mk_domain(160)}"),
        )
        assert response.status_code == 422

    async def test_register_rejects_password_longer_than_100(self, client: AsyncClient):
        long_password = f"{VALID_PASSWORD}{'a' * 90}"
        response = await client.post(
            "/auth/register",
            json=_register_payload("user120@example.com", long_password),
        )
        assert response.status_code == 422

    async def test_login_rejects_domain_longer_than_159(self, client: AsyncClient):
        response = await client.post(
            "/auth/login",
            data={"username": f"u@{_mk_domain(160)}", "password": VALID_PASSWORD},
        )
        assert response.status_code == 400

    async def test_login_rejects_password_longer_than_100(self, client: AsyncClient):
        response = await client.post(
            "/auth/login",
            data={
                "username": "user120@example.com",
                "password": f"{VALID_PASSWORD}{'a' * 90}",
            },
        )
        assert response.status_code == 400

    async def test_password_reset_request_rejects_domain_longer_than_159(self, client: AsyncClient):
        response = await client.post(
            "/auth/password-reset",
            json={"email": f"u@{_mk_domain(160)}"},
        )
        assert response.status_code == 422
