# tests/test_routes/test_security_fixes.py
"""
Регрессионные тесты для двух security-багов:

- issue #47: "Админ может редактировать чужой пост"
  (ТЗ 7.3.4: администратор может только удалять чужие посты, не редактировать)
- issue #48: "Не установлен лимит на запрос восстановление пароля"
  (5 попыток/сутки на email или IP, иначе 429)
"""
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from src.models.post import Post
from src.models.user import User


# ──────────────────────────────────────────────
# issue #47 — админ не может редактировать чужой пост
# ──────────────────────────────────────────────

class TestAdminCannotEditForeignPost:

    async def test_admin_cannot_update_others_post(
        self, client: AsyncClient, test_post: Post, admin_headers: dict
    ):
        """
        Админ пытается PUT /posts/{id} на пост обычного пользователя →
        должен получить 403, пост не должен измениться.
        """
        original_title = test_post.title

        response = await client.put(
            f"/posts/{test_post.id}",
            json={"title": "Hacked by admin"},
            headers=admin_headers,
        )
        assert response.status_code == 403

        # Убеждаемся что пост реально не изменился
        get_response = await client.get(f"/posts/{test_post.id}")
        assert get_response.json()["title"] == original_title

    async def test_admin_can_still_delete_foreign_post(
        self, client: AsyncClient, test_post: Post, admin_headers: dict
    ):
        """
        Регрессия: убеждаемся что фикс #47 не задел delete_post —
        админ по-прежнему МОЖЕТ удалять чужие посты (ТЗ 7.3.4).
        """
        response = await client.delete(f"/posts/{test_post.id}", headers=admin_headers)
        assert response.status_code == 204

    async def test_author_can_still_edit_own_post(
        self, client: AsyncClient, test_post: Post, auth_headers: dict
    ):
        """Регрессия: автор по-прежнему может редактировать свой пост."""
        response = await client.put(
            f"/posts/{test_post.id}",
            json={"title": "Updated by real author"},
            headers=auth_headers,
        )
        assert response.status_code == 200
        assert response.json()["title"] == "Updated by real author"


# ──────────────────────────────────────────────
# issue #48 — rate limit на password-reset
# ──────────────────────────────────────────────

class TestPasswordResetRateLimit:

    async def test_sixth_request_is_blocked_with_429(
        self, client: AsyncClient, test_user: User, redis_client
    ):
        """
        5 запросов подряд на сброс пароля для одного email проходят,
        6-й должен вернуть 429.
        """
        await redis_client.delete(f"reset_attempts:email:{test_user.email.lower()}")
        await redis_client.delete("reset_attempts:ip:testclient")

        for i in range(5):
            response = await client.post(
                "/auth/password-reset", json={"email": test_user.email}
            )
            assert response.status_code == 200, f"Request {i+1} unexpectedly blocked"

        sixth_response = await client.post(
            "/auth/password-reset", json={"email": test_user.email}
        )
        assert sixth_response.status_code == 429

    async def test_rate_limit_applies_even_for_nonexistent_email(
        self, client: AsyncClient, redis_client
    ):
        """
        Лимит должен работать даже для несуществующего email — иначе можно
        было бы через отсутствие блокировки угадать, зарегистрирован ли email.
        """
        fake_email = "definitely-not-registered-xyz@example.com"

        # [FIX] Чистим ключи перед тестом — иначе лимит по IP (testclient)
        # может быть уже частично исчерпан другими тестами этого файла.
        await redis_client.delete(f"reset_attempts:email:{fake_email.lower()}")
        await redis_client.delete("reset_attempts:ip:testclient")

        for i in range(5):
            response = await client.post(
                "/auth/password-reset", json={"email": fake_email}
            )
            # Всегда 200 с generic-сообщением, не раскрывающим существование email
            assert response.status_code == 200

        sixth_response = await client.post(
            "/auth/password-reset", json={"email": fake_email}
        )
        assert sixth_response.status_code == 429

    async def test_different_emails_have_independent_limits_but_shared_ip_limit(
        self, client: AsyncClient, test_user: User, redis_client
    ):
        """
        Лимит считается и по email, и по IP. В тестовом окружении все запросы
        идут с одного IP — значит совокупный лимит по IP должен сработать
        даже при переключении между разными email раньше, чем 5 попыток
        на каждый email по отдельности.
        """
        # [FIX] Тот же общий IP-ключ (testclient) используется всеми тестами
        # этого файла — без очистки лимит мог быть исчерпан предыдущим тестом
        # ещё до первого запроса здесь.
        await redis_client.delete("reset_attempts:ip:testclient")
        for i in range(5):
            await redis_client.delete(f"reset_attempts:email:probe{i}@example.com")
        await redis_client.delete("reset_attempts:email:probe-final@example.com")

        # Исчерпываем лимит по IP, используя разные email
        for i in range(5):
            response = await client.post(
                "/auth/password-reset",
                json={"email": f"probe{i}@example.com"},
            )
            assert response.status_code == 200

        # 6-й запрос — с ещё одним новым email, но с того же IP — должен быть заблокирован
        blocked_response = await client.post(
            "/auth/password-reset", json={"email": "probe-final@example.com"}
        )
        assert blocked_response.status_code == 429
