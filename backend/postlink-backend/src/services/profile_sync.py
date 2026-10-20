# src/services/profile_sync.py
"""
[issue #135] Синхронизация профиля (username/avatar) с Live-чатом.

Сообщения в чате хранят username/avatar как снимок на момент отправки
(см. websocket/routes.py::_handle_message). При смене ника или аватара
в профиле (PUT /users/me, POST /users/me/avatar) нужно:

  1. Обновить снимки во всех сообщениях пользователя во всех чатах,
     где он когда-либо писал (ChatHandler.update_author_snapshot);
  2. Разослать WS-событие `profile_updated` всем, кто сейчас подключён
     к этим чатам — чтобы у остальных участников обновилось без
     перезагрузки страницы (frontend#135).

Список затронутых постов берём из PostgreSQL (comments.user_id) —
Redis не хранит обратный индекс user_id → post_id.
"""

from __future__ import annotations

import logging

from sqlalchemy.ext.asyncio import AsyncSession

from src.core.redis import redis_client
from src.crud.comment import comment_crud
from src.models.user import User
from src.websocket.chat_handler import ChatHandler
from src.websocket.manager import manager

logger = logging.getLogger(__name__)


async def sync_profile_to_chats(db: AsyncSession, user: User) -> None:
    """
    Обновить username/avatar пользователя во всех Live-чатах, где у него
    есть сообщения, и разослать `profile_updated` подключённым клиентам.

    Вызывается после успешного изменения username (PUT /users/me) и
    после загрузки аватара (POST /users/me/avatar). Ошибки не должны
    ронять сам запрос смены профиля — только логируются.
    """
    try:
        comments = await comment_crud.get_all_by_user_id(db, user.id)
    except Exception as exc:
        logger.error("Failed to load comments for profile sync, user %s: %s", user.id, exc)
        return

    post_ids = {str(comment.post_id) for comment in comments}
    if not post_ids:
        return

    chat = ChatHandler(redis_client)
    event = {
        "type": "profile_updated",
        "user_id": str(user.id),
        "username": user.username,
        "avatar": user.avatar_url,
    }

    for post_id in post_ids:
        try:
            changed = await chat.update_author_snapshot(
                post_id, str(user.id), user.username, user.avatar_url
            )
        except Exception as exc:
            logger.warning(
                "Failed to update Redis snapshot for user %s in post %s: %s",
                user.id, post_id, exc,
            )
            continue

        if changed:
            try:
                await manager.broadcast(post_id, event)
            except Exception as exc:
                logger.warning(
                    "Failed to broadcast profile_updated for user %s in post %s: %s",
                    user.id, post_id, exc,
                )
