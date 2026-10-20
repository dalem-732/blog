import pytest
from datetime import datetime

from src.websocket.chat_handler import ChatHandler

pytestmark = pytest.mark.asyncio


class TestChatHandler:
    """
    Тесты для ChatHandler (ТЗ стр.16-17, 26-27).

    [FIX] Файл синхронизирован с актуальным ChatHandler:
    - check_rate_limit (sync) больше не существует — только асинхронный
      check_rate_limit_redis(user_id, is_admin), Redis-based.
    - get_message_by_id переименован в get_message.
    - delete_message/clear_chat больше не принимают is_admin — проверка
      прав теперь целиком в websocket/routes.py, ChatHandler отвечает
      только за хранение в Redis.
    - get_reactions как отдельного метода нет — реакции читаются из
      самого сообщения (load_history/get_message)["reactions"].
    - validate_image убран из класса целиком (тесты на него удалены —
      см. отдельное примечание в конце файла: в чате сейчас нет загрузки
      изображений, это не реализованная фича, а не баг).
    """

    async def test_validate_message_success(self):
        """Тест успешной валидации сообщения"""
        handler = ChatHandler(None)

        is_valid, message = handler.validate_message("Hello, world!")

        assert is_valid is True
        assert message == "Hello, world!"

    async def test_validate_message_empty(self):
        """Тест пустого сообщения"""
        handler = ChatHandler(None)

        is_valid, message = handler.validate_message("")

        assert is_valid is False
        assert "пустым" in message.lower()

    async def test_validate_message_too_long(self):
        """Тест слишком длинного сообщения (>1000 символов, ТЗ п.8.6)"""
        handler = ChatHandler(None)
        long_message = "a" * 1001

        is_valid, message = handler.validate_message(long_message)

        assert is_valid is False
        assert "слишком длинное" in message.lower()

    async def test_validate_message_xss_protection(self):
        """Тест защиты от XSS (ТЗ стр.27) — экранирование, а не отклонение"""
        handler = ChatHandler(None)
        xss_message = "<script>alert('xss')</script>Hello"

        is_valid, message = handler.validate_message(xss_message)

        assert is_valid is True
        assert "<script>" not in message
        assert "&lt;script&gt;" in message
        assert "Hello" in message

    async def test_check_rate_limit_user(self, redis_client):
        """Тест rate limiting для обычного пользователя (ТЗ стр.17) — 5/60с через Redis"""
        handler = ChatHandler(redis_client)
        user_id = f"test-user-{datetime.now().timestamp()}"
        await redis_client.delete(f"chat_rate:{user_id}")

        for i in range(5):
            assert await handler.check_rate_limit_redis(user_id, is_admin=False) is True

        # 6-е сообщение должно быть отклонено
        assert await handler.check_rate_limit_redis(user_id, is_admin=False) is False

    async def test_check_rate_limit_admin(self, redis_client):
        """Тест rate limiting для админа - без лимита (ТЗ стр.18)"""
        handler = ChatHandler(redis_client)
        admin_id = f"test-admin-{datetime.now().timestamp()}"
        await redis_client.delete(f"chat_rate:{admin_id}")

        # Админ может писать сколько угодно
        for i in range(10):
            assert await handler.check_rate_limit_redis(admin_id, is_admin=True) is True

    async def test_save_and_load_history(self, redis_client):
        """Тест сохранения и загрузки истории"""
        handler = ChatHandler(redis_client)
        post_id = "test-post-123"
        await redis_client.delete(f"chat:{post_id}")

        message = {
            "post_id": post_id,
            "user_id": "user-1",
            "username": "testuser",
            "message": "Hello!",
            "timestamp": datetime.now().isoformat()
        }

        message_id = await handler.save_message(post_id, message)
        assert message_id is not None

        history = await handler.load_history(post_id)
        assert len(history) >= 1
        assert history[-1]["id"] == message_id
        assert history[-1]["message"] == "Hello!"

    async def test_delete_message(self, redis_client):
        """
        Тест удаления сообщения.
        Права (свой / чужой / админ) проверяются в websocket/routes.py
        до вызова delete_message — здесь тестируется только слой хранения.
        """
        handler = ChatHandler(redis_client)
        post_id = "test-post-delete"
        await redis_client.delete(f"chat:{post_id}")

        msg1_id = await handler.save_message(post_id, {"message": "Message 1"})
        msg2_id = await handler.save_message(post_id, {"message": "Message 2"})

        result = await handler.delete_message(post_id, msg1_id)
        assert result is True

        history = await handler.load_history(post_id)
        assert len(history) == 1
        assert history[0]["id"] == msg2_id

    async def test_delete_message_not_found(self, redis_client):
        """Удаление несуществующего сообщения должно возвращать False, не падать"""
        handler = ChatHandler(redis_client)
        post_id = "test-post-delete-missing"
        await redis_client.delete(f"chat:{post_id}")

        await handler.save_message(post_id, {"message": "Test"})

        result = await handler.delete_message(post_id, "nonexistent-id")
        assert result is False

    async def test_add_reaction(self, redis_client):
        """Тест добавления реакции (ТЗ стр.16) — toggle, реакции хранятся в самом сообщении"""
        handler = ChatHandler(redis_client)
        post_id = "test-post-reactions"
        user_id = "user-1"
        await redis_client.delete(f"chat:{post_id}")

        msg_id = await handler.save_message(post_id, {"message": "Test", "reactions": {}})

        result = await handler.add_reaction(post_id, msg_id, user_id, "👍")
        assert result is True

        message = await handler.get_message(post_id, msg_id)
        assert "👍" in message["reactions"]
        assert user_id in message["reactions"]["👍"]

    async def test_add_reaction_toggle_removes_it(self, redis_client):
        """Повторная реакция тем же пользователем снимает её (toggle)"""
        handler = ChatHandler(redis_client)
        post_id = "test-post-reactions-toggle"
        user_id = "user-1"
        await redis_client.delete(f"chat:{post_id}")

        msg_id = await handler.save_message(post_id, {"message": "Test", "reactions": {}})

        await handler.add_reaction(post_id, msg_id, user_id, "👍")
        await handler.add_reaction(post_id, msg_id, user_id, "👍")

        message = await handler.get_message(post_id, msg_id)
        assert "👍" not in message.get("reactions", {})

    async def test_update_author_snapshot(self, redis_client):
        """[issue #135] Обновление username/avatar во всех сообщениях автора"""
        handler = ChatHandler(redis_client)
        post_id = "test-post-snapshot"
        user_id = "user-1"
        await redis_client.delete(f"chat:{post_id}")

        await handler.save_message(
            post_id,
            {"user_id": user_id, "username": "OldName", "avatar": "old.png", "message": "Hi"},
        )
        await handler.save_message(
            post_id,
            {"user_id": "other-user", "username": "Someone", "avatar": None, "message": "Yo"},
        )

        changed = await handler.update_author_snapshot(post_id, user_id, "NewName", "new.png")
        assert changed is True

        history = await handler.load_history(post_id)
        mine = next(m for m in history if m["user_id"] == user_id)
        other = next(m for m in history if m["user_id"] == "other-user")

        assert mine["username"] == "NewName"
        assert mine["avatar"] == "new.png"
        # Чужие сообщения не трогаем
        assert other["username"] == "Someone"

    async def test_update_author_snapshot_no_messages(self, redis_client):
        """Если у пользователя нет сообщений в чате — ничего не меняется"""
        handler = ChatHandler(redis_client)
        post_id = "test-post-snapshot-empty"
        await redis_client.delete(f"chat:{post_id}")

        await handler.save_message(
            post_id,
            {"user_id": "other-user", "username": "Someone", "avatar": None, "message": "Yo"},
        )

        changed = await handler.update_author_snapshot(post_id, "user-1", "NewName", "new.png")
        assert changed is False

    async def test_clear_chat(self, redis_client):
        """Тест очистки чата (вызывается при удалении поста — routes/posts.py)"""
        handler = ChatHandler(redis_client)
        post_id = "test-post-clear"
        await redis_client.delete(f"chat:{post_id}")

        await handler.save_message(post_id, {"message": "Message 1"})
        await handler.save_message(post_id, {"message": "Message 2"})
        await handler.save_message(post_id, {"message": "Message 3"})

        await handler.clear_chat(post_id)

        history = await handler.load_history(post_id)
        assert len(history) == 0

    async def test_get_message(self, redis_client):
        """Тест получения сообщения по ID"""
        handler = ChatHandler(redis_client)
        post_id = "test-post-get"
        await redis_client.delete(f"chat:{post_id}")

        msg_id = await handler.save_message(post_id, {"message": "Test Message"})

        message = await handler.get_message(post_id, msg_id)
        assert message is not None
        assert message["id"] == msg_id
        assert message["message"] == "Test Message"

        not_found = await handler.get_message(post_id, "nonexistent-id")
        assert not_found is None


# ─────────────────────────────────────────────────────────────
# [ПРИМЕЧАНИЕ] validate_image / загрузка изображений в чат
# ─────────────────────────────────────────────────────────────
# Раньше здесь были test_validate_image_success/_too_large/_wrong_format —
# они тестировали ChatHandler.validate_image, которого в текущем коде нет
# ни в src/websocket/chat_handler.py, ни в src/websocket/routes.py.
# Загрузка изображений в чат сейчас не реализована как фича вообще
# (только текстовые сообщения, реакции, удаление). Тесты были рассинхронизированы
# с кодом задолго до этого МР. Если фича нужна по ТЗ — стоит завести отдельную
# задачу на реализацию + тесты, а не восстанавливать тесты на несуществующий метод.
