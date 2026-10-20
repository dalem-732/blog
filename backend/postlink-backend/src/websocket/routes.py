# src/websocket/routes.py
"""
WebSocket-роуты: live-чат под постом и inbox-стрим уведомлений.

═══════════════════════════════════════════════════════════════
Live-чат
  wss://.../posts/{post_id}/chat

  [issue #54] Авторизация — из HttpOnly cookie access_token (тот же,
  что ставят /auth/login и /auth/refresh). ?token=<access_token> в query
  — legacy fallback на переходный период, использовать НЕ НУЖНО: JWT
  в URL — риск утечки через логи браузера/прокси. FE не должен
  передавать токен через query для новых интеграций.
  • Токен (cookie или fallback) опционален: гости подключаются без
    него (read-only)
  • Авторизованные пользователи могут отправлять, удалять и реагировать
  • Администраторы могут удалять любые сообщения

Типы входящих сообщений (JSON):
  { "type": "message",  "message": "текст" }
  { "type": "delete",   "message_id": "uuid" }
  { "type": "reaction", "message_id": "uuid", "reaction": "👍" }
  { "type": "ping" }                            ← keepalive от клиента

Типы исходящих сообщений:
  { "type": "history",  "messages": [...] }     ← сразу после подключения
  { "type": "message",  "message": {...} }      ← broadcast новое сообщение
  { "type": "delete",   "message_id": "..." }   ← broadcast удаление
  { "type": "reaction", "message_id": "...", "reaction": "...", "user_id": "..." }
  { "type": "error",    "message": "..." }      ← только отправителю
  { "type": "pong" }                            ← ответ на ping
  { "type": "profile_updated", "user_id": "...", "username": "...", "avatar": "..." }
                                                 ← [issue #135] broadcast всем
    подключённым к комнате после смены username/avatar автором одного
    из сообщений в этом чате (PUT /users/me, POST /users/me/avatar).
    FE должен пропатчить authorName/authorAvatar у всех сообщений с
    совпадающим user_id. Redis-снимки в истории тоже уже обновлены —
    новые подключения/reconnect получат актуальные данные через
    { "type": "history" } без отдельной обработки этого события.
    См. docs/ws-chat-fe-be-contract.md.

═══════════════════════════════════════════════════════════════
Inbox notifications stream (issue #52)
  wss://.../notifications/stream

  [issue #54] Авторизация — из HttpOnly cookie access_token в приоритете.
  ?token=<access_token> в query — legacy fallback, использовать НЕ НУЖНО.
  • Токен (cookie или fallback) обязателен (валидный access JWT, активный User)
  • Без / невалидный / неактивный → close 1008, без гостевого канала
  • In-memory fan-out по user_id (несколько вкладок); multi-worker — MVP risk

Входящие:
  { "type": "ping" } → { "type": "pong" }

Исходящие:
  {
    "type": "notification.created",
    "notification": { ...NotificationResponse... },
    "unread_count": <int>
  }
  { "type": "unread_count.updated", "unread_count": <int> }
    ← после mark-all-read / mark-one-read (синхронизация вкладок)
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from uuid import UUID

import sentry_sdk
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query, Depends

from src.auth.jwt import AuthService
from src.core.database import get_session_factory
from src.core.redis import redis_client
from src.crud import comment_crud, post_crud, user_crud
from src.crud.notification import notification_crud
from src.models.user import User
from src.schemas.comment import CommentCreate
from src.services.push_service import push_service
from src.schemas.push_subscription import PushNotification
from src.crud.push_subscription import push_subscription_crud
from src.utils.toxicity import is_message_toxic
from src.websocket.chat_handler import ChatHandler
from src.websocket.inbox_notify import notify_inbox_created
from src.websocket.manager import manager
from src.websocket.user_manager import inbox_manager

logger = logging.getLogger(__name__)
router = APIRouter(tags=["WebSocket"])


# ─────────────────────────────────────────────────────────────
# Вспомогательные функции
# ─────────────────────────────────────────────────────────────

def _access_token_from_websocket(websocket: WebSocket, query_token: str | None) -> str | None:
    """
    [issue #54] Единая точка резолва access-токена для всех user-level WS.

    Cookie first — access_token из HttpOnly cookie (тот же cookie, что
    ставят /auth/login и /auth/refresh для REST). ?token= в query —
    legacy fallback на переходный период, пока FE (#86) не перешёл
    полностью на cookie-only: JWT в URL попадает в логи браузера/прокси,
    это временное решение с планом удаления, а не целевой контракт.
    """
    return websocket.cookies.get("access_token") or query_token


async def _resolve_user(token: str | None, db_session_factory) -> User | None:
    """Возвращает User по JWT-токену или None для гостя."""
    if not token:
        return None
    payload = AuthService.verify_token(token, "access")
    if not payload:
        return None
    user_id = payload.get("sub")
    if not user_id:
        return None
    try:
        user_uuid = UUID(user_id)
    except ValueError:
        return None
    async with db_session_factory() as db:
        user = await user_crud.get_by_id(db, user_uuid)
    if not user or not user.is_active:
        return None
    return user


async def _send_error(ws: WebSocket, message: str) -> None:
    """Отправить сообщение об ошибке только этому клиенту."""
    try:
        await ws.send_json({"type": "error", "message": message})
    except Exception:
        pass


# ─────────────────────────────────────────────────────────────
# Обработчики входящих сообщений
# ─────────────────────────────────────────────────────────────

async def _handle_message(
    ws: WebSocket,
    data: dict,
    post_id: str,
    post_uuid: UUID,
    user: User,
    chat: ChatHandler,
    db_session_factory,
) -> None:
    """Отправка нового сообщения в чат."""

    # Rate limit через Redis — работает при любом кол-ве воркеров
    if not await chat.check_rate_limit_redis(str(user.id), user.is_admin):
        await _send_error(ws, "Превышен лимит: не более 5 сообщений в минуту.")
        return

    # Валидация текста
    message_text = data.get("message", "")
    is_valid, result = chat.validate_message(message_text)
    if not is_valid:
        await _send_error(ws, result)
        return

    # Проверка токсичности (stretch-фича; при недоступной модели пропускаем)
    try:
        if await is_message_toxic(result):
            logger.warning("Toxic message blocked from user %s", user.id)
            await _send_error(ws, "Сообщение нарушает правила общения и не было отправлено.")
            return
    except Exception as exc:
        # transformers/модель недоступны — не блокируем отправку
        logger.error("Toxicity check failed (skipping): %s", exc)

    # Формируем payload
    message = {
        "post_id": post_id,
        "user_id": str(user.id),
        "username": user.username,
        "avatar": user.avatar_url,
        "message": result,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "reactions": {},
    }

    # Сохраняем в Redis
    message_id = await chat.save_message(post_id, message)
    message["id"] = message_id

    # Сохраняем ссылку в PostgreSQL + отправляем push-уведомление
    async with db_session_factory() as db:
        await comment_crud.create(
            db,
            CommentCreate(
                post_id=post_uuid,
                user_id=user.id,
                redis_message_id=message_id,
            ),
        )

        post = await post_crud.get_by_id(db, post_uuid)
        if post and post.author_id != user.id:
            # [NEW, issue #109] Inbox-уведомление — параллельно с push,
            # не заменяет его. Отдельная система, EN-копирайт по контракту.
            # [issue #52] После create — WS notification.created получателю.
            try:
                notification = await notification_crud.create(
                    db,
                    user_id=post.author_id,
                    title="New comment on your post",
                    body=f"{user.username} commented on your post.",
                    url=f"/posts/{post_id}",
                    event_type="comment_on_post",
                )
                await notify_inbox_created(db, notification)
            except Exception as exc:
                logger.error("Inbox notification creation failed: %s", exc)
                sentry_sdk.capture_exception(exc)

            try:
                await push_service.send_to_all_user_subscriptions(
                    db,
                    post.author_id,
                    PushNotification(
                        title=f"Новый комментарий от {user.username}",
                        body=result[:100],
                        url=f"/posts/{post_id}",
                        icon="/icons/icon-192.png",
                    ),
                    push_subscription_crud,
                )
            except Exception as exc:
                logger.error("Push notification failed: %s", exc)
                sentry_sdk.capture_exception(exc)

    # Рассылаем всем в комнате
    await manager.broadcast(post_id, {"type": "message", "message": message})
    logger.info("Message %s broadcast to room %s", message_id, post_id)


async def _handle_delete(
    ws: WebSocket,
    data: dict,
    post_id: str,
    post_uuid: UUID,
    user: User,
    chat: ChatHandler,
    db_session_factory,
) -> None:
    """Удаление сообщения."""
    message_id = data.get("message_id")
    if not message_id:
        await _send_error(ws, "Не указан message_id.")
        return

    # Загружаем сообщение из Redis, чтобы проверить автора
    target = await chat.get_message(post_id, message_id)
    if not target:
        await _send_error(ws, "Сообщение не найдено.")
        return

    is_own = target.get("user_id") == str(user.id)
    if not is_own and not user.is_admin:
        await _send_error(ws, "Нет прав на удаление этого сообщения.")
        return

    # Удаляем из Redis
    deleted = await chat.delete_message(post_id, message_id)
    if not deleted:
        await _send_error(ws, "Не удалось удалить сообщение.")
        return

    # Удаляем ссылку из PostgreSQL — прямым запросом по redis_message_id
    async with db_session_factory() as db:
        comment = await comment_crud.get_by_redis_message_id(db, message_id)
        if comment:
            await comment_crud.delete(db, comment.id)

    # Рассылаем всем
    await manager.broadcast(post_id, {"type": "delete", "message_id": message_id})
    logger.info(
        "Message %s deleted from room %s by %s (admin=%s)",
        message_id, post_id, user.id, user.is_admin,
    )


async def _handle_reaction(
    ws: WebSocket,
    data: dict,
    post_id: str,
    user: User,
    chat: ChatHandler,
) -> None:
    """Добавление / снятие реакции (toggle)."""
    message_id = data.get("message_id")
    reaction = data.get("reaction")

    if not message_id or not reaction:
        await _send_error(ws, "Укажите message_id и reaction.")
        return

    success = await chat.add_reaction(post_id, message_id, str(user.id), reaction)
    if not success:
        await _send_error(ws, "Не удалось обновить реакцию.")
        return

    # Рассылаем всем — каждый клиент обновляет счётчик у себя
    await manager.broadcast(post_id, {
        "type": "reaction",
        "message_id": message_id,
        "reaction": reaction,
        "user_id": str(user.id),
    })


# ─────────────────────────────────────────────────────────────
# Inbox notifications stream (issue #52)
# ─────────────────────────────────────────────────────────────

@router.websocket("/notifications/stream")
async def websocket_notifications_stream(
    websocket: WebSocket,
    token: str = Query(None),
    db_session_factory=Depends(get_session_factory),
):
    """
    User-level WebSocket для real-time inbox.
    Только авторизованный активный пользователь; гости не принимаются.
    """
    client_ip = websocket.client.host if websocket.client else "unknown"
    logger.info("Inbox WS connect attempt — IP: %s", client_ip)

    resolved_token = _access_token_from_websocket(websocket, token)
    user = await _resolve_user(resolved_token, db_session_factory)
    if not user:
        # Не accept как гость — закрываем handshake (код 1008 policy violation)
        await websocket.close(code=1008)
        logger.info("Inbox WS rejected — missing/invalid token or inactive user")
        return

    user_id = str(user.id)
    await inbox_manager.connect(user_id, websocket)

    try:
        while True:
            try:
                data = await websocket.receive_json()
            except WebSocketDisconnect:
                raise
            except Exception:
                # Невалидный JSON — не роняем соединение
                continue

            if data.get("type") == "ping":
                await websocket.send_json({"type": "pong"})

    except WebSocketDisconnect:
        logger.info("Inbox WS disconnected — user %s", user_id)

    except Exception as exc:
        logger.error("Inbox WS critical error — user %s: %s", user_id, exc)
        sentry_sdk.capture_exception(exc)

    finally:
        inbox_manager.disconnect(user_id, websocket)


# ─────────────────────────────────────────────────────────────
# Live-чат под постом
# ─────────────────────────────────────────────────────────────

@router.websocket("/posts/{post_id}/chat")
async def websocket_chat_endpoint(
    websocket: WebSocket,
    post_id: str,
    token: str = Query(None),
    db_session_factory=Depends(get_session_factory),
):
    """
    WebSocket-эндпоинт live-чата.
    Токен опционален — гости подключаются в режиме read-only.

    db_session_factory — переопределяемая в тестах фабрика КОРОТКИХ сессий
    (см. get_session_factory в core/database.py). Сама зависимость
    резолвится один раз при подключении, но возвращает не сессию, а
    callable — вызывается заново на каждую операцию ниже, а не держит
    одну сессию открытой на всё время жизни соединения.
    """
    client_ip = websocket.client.host if websocket.client else "unknown"
    logger.info("WS connect attempt — post: %s, IP: %s", post_id, client_ip)

    # ── 1. Валидация post_id ────────────────────────────────
    try:
        post_uuid = UUID(post_id)
    except ValueError:
        await websocket.accept()
        await _send_error(websocket, "Неверный идентификатор поста.")
        await websocket.close(code=1008)
        return

    # ── 2. Проверка существования поста ────────────────────
    async with db_session_factory() as db:
        post = await post_crud.get_by_id(db, post_uuid)
    if not post:
        await websocket.accept()
        await _send_error(websocket, "Пост не найден.")
        await websocket.close(code=1008)
        return

    # ── 3. Авторизация (гость — допустим) ──────────────────
    resolved_token = _access_token_from_websocket(websocket, token)
    user = await _resolve_user(resolved_token, db_session_factory)
    user_label = f"user:{user.id}" if user else "guest"
    logger.info("WS auth — post: %s, %s", post_id, user_label)

    # ── 4. Принимаем соединение ─────────────────────────────
    # manager.connect вызывает websocket.accept() внутри
    chat = ChatHandler(redis_client)
    await manager.connect(post_id, websocket)
    logger.info(
        "WS connected — post: %s, %s, total: %d",
        post_id, user_label, manager.get_connections_count(post_id),
    )

    try:
        # ── 5. Отправляем историю ───────────────────────────
        history = await chat.load_history(post_id)
        await websocket.send_json({"type": "history", "messages": history})
        logger.debug("History sent — %d messages to %s", len(history), user_label)

        # ── 6. Основной цикл ────────────────────────────────
        while True:
            try:
                data = await websocket.receive_json()
            except WebSocketDisconnect:
                raise
            except Exception:
                # Невалидный JSON — не роняем соединение
                await _send_error(websocket, "Ожидается JSON.")
                continue

            msg_type = data.get("type", "message")

            # keepalive
            if msg_type == "ping":
                await websocket.send_json({"type": "pong"})
                continue

            # Гость не может ничего делать кроме чтения
            if not user:
                await _send_error(websocket, "Чтобы участвовать в чате, войдите в аккаунт.")
                continue

            # Диспетчер типов
            if msg_type == "message":
                await _handle_message(websocket, data, post_id, post_uuid, user, chat, db_session_factory)
            elif msg_type == "delete":
                await _handle_delete(websocket, data, post_id, post_uuid, user, chat, db_session_factory)
            elif msg_type == "reaction":
                await _handle_reaction(websocket, data, post_id, user, chat)
            else:
                await _send_error(websocket, f"Неизвестный тип сообщения: {msg_type!r}")

    except WebSocketDisconnect:
        logger.info("WS disconnected — post: %s, %s", post_id, user_label)

    except Exception as exc:
        logger.error("WS critical error — post: %s, %s: %s", post_id, user_label, exc)
        sentry_sdk.capture_exception(exc)
        await _send_error(websocket, "Внутренняя ошибка сервера.")

    finally:
        manager.disconnect(post_id, websocket)
        logger.info(
            "WS cleanup done — post: %s, %s, remaining: %d",
            post_id, user_label, manager.get_connections_count(post_id),
        )
