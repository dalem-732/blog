# src/websocket/user_manager.py
"""
In-memory менеджер WebSocket-соединений по user_id (inbox stream).

Отдельно от chat ConnectionManager (комнаты по post_id).
MVP: один процесс / sticky sessions; Redis pub/sub — follow-up (issue #52).
"""

from __future__ import annotations

import logging
from datetime import datetime
from typing import Dict, Set

from fastapi import WebSocket

logger = logging.getLogger(__name__)


class UserConnectionManager:
    """Несколько вкладок одного пользователя — несколько сокетов на один user_id."""

    def __init__(self) -> None:
        self.active_connections: Dict[str, Set[WebSocket]] = {}
        self.connection_times: Dict[WebSocket, datetime] = {}

    async def connect(self, user_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        if user_id not in self.active_connections:
            self.active_connections[user_id] = set()
        self.active_connections[user_id].add(websocket)
        self.connection_times[websocket] = datetime.now()
        logger.info(
            "Inbox WS connected — user %s, total: %d",
            user_id,
            self.get_connections_count(user_id),
        )

    def disconnect(self, user_id: str, websocket: WebSocket) -> None:
        if user_id in self.active_connections:
            self.active_connections[user_id].discard(websocket)
            if not self.active_connections[user_id]:
                del self.active_connections[user_id]
            if websocket in self.connection_times:
                del self.connection_times[websocket]
            logger.info(
                "Inbox WS disconnected — user %s, remaining: %d",
                user_id,
                self.get_connections_count(user_id),
            )

    async def send_to_user(self, user_id: str, payload: dict) -> None:
        """Доставить payload всем открытым соединениям пользователя."""
        connections = self.active_connections.get(user_id)
        if not connections:
            return

        disconnected: Set[WebSocket] = set()
        for connection in connections:
            try:
                await connection.send_json(payload)
            except Exception as exc:
                logger.error("Inbox WS send failed for user %s: %s", user_id, exc)
                disconnected.add(connection)

        for conn in disconnected:
            self.disconnect(user_id, conn)

    def get_connections_count(self, user_id: str) -> int:
        return len(self.active_connections.get(user_id, set()))


inbox_manager = UserConnectionManager()
