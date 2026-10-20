# src/routes/__init__.py
# WebSocket подключается через src/websocket/routes.py в main.py.
from .auth import router as auth_router
from .posts import router as posts_router
from .user import router as user_router
from .comment import router as comment_router

__all__ = [
    "auth_router",
    "posts_router",
    "user_router",
    "comment_router",
]
