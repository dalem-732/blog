from fastapi import WebSocket
from typing import Dict, Set
import json
import logging
from datetime import datetime

logger = logging.getLogger(__name__)


class ConnectionManager:
    def __init__(self):
        self.active_connections: Dict[str, Set[WebSocket]] = {}
        self.connection_times: Dict[WebSocket, datetime] = {}  # для мониторинга

    async def connect(self, post_id: str, websocket: WebSocket):
        await websocket.accept()
        if post_id not in self.active_connections:
            self.active_connections[post_id] = set()
        self.active_connections[post_id].add(websocket)
        self.connection_times[websocket] = datetime.now()
        logger.info(f"Client connected to post {post_id}")

    def disconnect(self, post_id: str, websocket: WebSocket):
        if post_id in self.active_connections:
            self.active_connections[post_id].discard(websocket)
            if not self.active_connections[post_id]:
                del self.active_connections[post_id]
            if websocket in self.connection_times:
                del self.connection_times[websocket]
            logger.info(f"Client disconnected from post {post_id}")

    async def broadcast(self, post_id: str, message: dict):
        """Отправить сообщение всем в комнате"""
        if post_id in self.active_connections:
            disconnected = set()
            for connection in self.active_connections[post_id]:
                try:
                    await connection.send_json(message)
                except Exception as e:
                    logger.error(f"Error broadcasting to client: {e}")
                    disconnected.add(connection)

            # Очищаем отключившихся
            for conn in disconnected:
                self.disconnect(post_id, conn)

    def get_connections_count(self, post_id: str) -> int:
        """Количество подключений к посту (для мониторинга)"""
        return len(self.active_connections.get(post_id, set()))


manager = ConnectionManager()