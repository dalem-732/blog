# src/websocket/chat_handler.py
"""
ChatHandler — вся работа с Redis для одного чата.

Ключи Redis:
  chat:{post_id}       — список сообщений (rpush, от старых к новым)
  chat_rate:{user_id}  — счётчик rate limit (incr + expire 60s)

Порядок сообщений: rpush + lrange(0, -1) = хронологический (старые → новые).
"""

from __future__ import annotations

import json
import logging
import uuid
from typing import Optional

import sentry_sdk
from redis.asyncio import Redis

logger = logging.getLogger(__name__)

_MESSAGE_LIMIT = 5     # сообщений в минуту на пользователя
_MAX_HISTORY   = 50    # сколько хранить в Redis на пост
_MAX_LEN       = 1000  # макс. длина сообщения (ТЗ п.8.6)


class ChatHandler:
    """Инкапсулирует всю логику хранения чата в Redis."""

    def __init__(self, redis_client: Redis) -> None:
        self.redis = redis_client

    # ─────────────────────────────────────────────
    # Внутренние утилиты
    # ─────────────────────────────────────────────

    def _key(self, post_id: str) -> str:
        return f"chat:{post_id}"

    def _rate_key(self, user_id: str) -> str:
        return f"chat_rate:{user_id}"

    async def _load_raw(self, post_id: str) -> list[str]:
        """Сырые JSON-строки из Redis (от старых к новым)."""
        try:
            return await self.redis.lrange(self._key(post_id), 0, -1)
        except Exception as exc:
            logger.error("Redis lrange failed for post %s: %s", post_id, exc)
            sentry_sdk.capture_exception(exc)
            return []

    def _parse(self, raw: list[str]) -> list[dict]:
        parsed = []
        for item in raw:
            try:
                parsed.append(json.loads(item))
            except json.JSONDecodeError as exc:
                logger.warning("Skipping corrupt Redis message: %s", exc)
        return parsed

    # ─────────────────────────────────────────────
    # История
    # ─────────────────────────────────────────────

    async def load_history(self, post_id: str) -> list[dict]:
        """
        Вернуть историю в хронологическом порядке (старые → новые).
        rpush гарантирует: lrange(0, -1) = правильный порядок.
        """
        messages = self._parse(await self._load_raw(post_id))
        logger.debug("History loaded: %d messages for post %s", len(messages), post_id)
        return messages

    # ─────────────────────────────────────────────
    # Запись / чтение / удаление
    # ─────────────────────────────────────────────

    async def save_message(self, post_id: str, message: dict) -> str:
        """
        Сохранить сообщение, вернуть его ID.
        rpush + ltrim(-N, -1) = окно последних _MAX_HISTORY сообщений.
        Входящий dict не мутируется.
        """
        message_id = str(uuid.uuid4())
        payload = {**message, "id": message_id}
        key = self._key(post_id)
        try:
            await self.redis.rpush(key, json.dumps(payload, ensure_ascii=False))
            await self.redis.ltrim(key, -_MAX_HISTORY, -1)
        except Exception as exc:
            logger.error("Failed to save message to Redis: %s", exc)
            sentry_sdk.capture_exception(exc)
            raise
        logger.info("Message %s saved to room %s", message_id, post_id)
        return message_id

    async def get_message(self, post_id: str, message_id: str) -> Optional[dict]:
        """Найти конкретное сообщение по ID."""
        for msg in self._parse(await self._load_raw(post_id)):
            if msg.get("id") == message_id:
                return msg
        return None

    async def delete_message(self, post_id: str, message_id: str) -> bool:
        """
        Удалить сообщение из Redis.
        Проверка прав (своё / чужое) выполняется в роуте до вызова этого метода.
        """
        key = self._key(post_id)
        try:
            raw = await self._load_raw(post_id)
            remaining = [
                item for item in raw
                if json.loads(item).get("id") != message_id
            ]
            if len(remaining) == len(raw):
                logger.warning("Message %s not found for deletion in room %s", message_id, post_id)
                return False
            await self.redis.delete(key)
            if remaining:
                await self.redis.rpush(key, *remaining)
        except Exception as exc:
            logger.error("Failed to delete message %s: %s", message_id, exc)
            sentry_sdk.capture_exception(exc)
            return False
        logger.info("Message %s deleted from room %s", message_id, post_id)
        return True

    async def clear_chat(self, post_id: str) -> None:
        """Очистить весь чат (вызывается при удалении поста)."""
        try:
            await self.redis.delete(self._key(post_id))
            logger.info("Chat cleared for post %s", post_id)
        except Exception as exc:
            logger.error("Failed to clear chat %s: %s", post_id, exc)

    # ─────────────────────────────────────────────
    # Реакции
    # ─────────────────────────────────────────────

    async def add_reaction(
        self,
        post_id: str,
        message_id: str,
        user_id: str,
        reaction: str,
    ) -> bool:
        """
        Toggle реакции: если пользователь уже поставил — убирает, иначе добавляет.
        Структура: reactions: {"👍": ["uid1", "uid2"], ...}
        """
        key = self._key(post_id)
        try:
            raw = await self._load_raw(post_id)
            updated: list[str] = []
            found = False
            for item in raw:
                msg = json.loads(item)
                if msg.get("id") == message_id:
                    found = True
                    reactions: dict = msg.setdefault("reactions", {})
                    users: list = reactions.setdefault(reaction, [])
                    if user_id in users:
                        users.remove(user_id)
                        if not users:
                            del reactions[reaction]
                    else:
                        users.append(user_id)
                    item = json.dumps(msg, ensure_ascii=False)
                updated.append(item)

            if not found:
                return False

            await self.redis.delete(key)
            if updated:
                await self.redis.rpush(key, *updated)
        except Exception as exc:
            logger.error("Failed to add reaction to message %s: %s", message_id, exc)
            sentry_sdk.capture_exception(exc)
            return False
        return True

    async def update_author_snapshot(
        self,
        post_id: str,
        user_id: str,
        username: str,
        avatar: Optional[str],
    ) -> bool:
        """
        [issue #135] Обновить снимок username/avatar во всех сообщениях
        пользователя в чате поста — после смены ника/аватара в профиле.

        Сообщения в Redis хранят username/avatar как снимок на момент
        отправки (см. _handle_message), поэтому при смене профиля их
        нужно перезаписать явно. Возвращает True, если что-то изменилось.
        """
        key = self._key(post_id)
        try:
            raw = await self._load_raw(post_id)
            updated: list[str] = []
            changed = False
            for item in raw:
                msg = json.loads(item)
                if msg.get("user_id") == user_id and (
                    msg.get("username") != username or msg.get("avatar") != avatar
                ):
                    msg["username"] = username
                    msg["avatar"] = avatar
                    item = json.dumps(msg, ensure_ascii=False)
                    changed = True
                updated.append(item)

            if not changed:
                return False

            await self.redis.delete(key)
            if updated:
                await self.redis.rpush(key, *updated)
        except Exception as exc:
            logger.error(
                "Failed to update author snapshot for user %s in post %s: %s",
                user_id, post_id, exc,
            )
            sentry_sdk.capture_exception(exc)
            return False
        logger.info("Author snapshot updated for user %s in room %s", user_id, post_id)
        return True

    # ─────────────────────────────────────────────
    # Валидация
    # ─────────────────────────────────────────────

    def validate_message(self, text: str) -> tuple[bool, str]:
        """
        Возвращает (True, очищенный_текст) или (False, текст_ошибки).
        Экранирует < > для защиты от XSS при рендере.
        """
        if not text or not text.strip():
            return False, "Сообщение не может быть пустым."
        if len(text) > _MAX_LEN:
            return False, f"Сообщение слишком длинное (максимум {_MAX_LEN} символов)."
        cleaned = text.replace("<", "&lt;").replace(">", "&gt;").strip()
        if cleaned != text:
            logger.warning("XSS attempt sanitized (first 80 chars): %.80s", text)
        return True, cleaned

    # ─────────────────────────────────────────────
    # Rate limiting
    # ─────────────────────────────────────────────

    async def check_rate_limit_redis(self, user_id: str, is_admin: bool) -> bool:
        """
        Redis-based rate limit: не более 5 сообщений в 60 секунд.
        Работает корректно при любом кол-ве воркеров uvicorn.
        При недоступности Redis — пропускаем (fail open).
        """
        if is_admin:
            return True
        key = self._rate_key(user_id)
        try:
            count = await self.redis.incr(key)
            if count == 1:
                # Первое сообщение в окне — устанавливаем TTL
                await self.redis.expire(key, 60)
            if count > _MESSAGE_LIMIT:
                logger.warning("Rate limit exceeded for user %s (count=%d)", user_id, count)
                return False
        except Exception as exc:
            logger.error("Rate limit Redis error (failing open): %s", exc)
        return True


# ─────────────────────────────────────────────
# Вспомогательные функции для тестов
# ─────────────────────────────────────────────

_handlers: dict[str, ChatHandler] = {}


def get_or_create_chat_handler(redis: Redis, post_id: str | None = None) -> ChatHandler:
    if post_id and post_id in _handlers:
        return _handlers[post_id]
    return ChatHandler(redis)


def set_chat_handler_for_test(post_id: str, handler: ChatHandler) -> None:
    _handlers[post_id] = handler


def clear_chat_handlers() -> None:
    _handlers.clear()
