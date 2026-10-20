# src/main.py
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import logging
import sys
import os

from src.core.config import settings
from src.core.database import engine as production_engine
from src.core.logging import setup_logging, setup_sentry
from src.middleware.logging_middleware import LoggingMiddleware
from src.middleware.security_headers_middleware import SecurityHeadersMiddleware

# [FIX 1.1] socket_router удалён — был мёртвым дублёром websocket/routes.py
from src.routes import auth_router, posts_router, user_router, comment_router
from src.websocket.routes import router as websocket_router
from src.routes.notifications import router as notifications_router
from src.routes.oauth import router as oauth_router

setup_logging()
setup_sentry()
logger = logging.getLogger(__name__)

IS_TESTING = (
    os.getenv("ENVIRONMENT") == "test"
    or "pytest" in sys.modules
    or any("pytest" in arg for arg in sys.argv)
    or os.getenv("POSTLINK_TESTING") == "1"
)

if IS_TESTING:
    logger.info("🧪 Тестовое окружение — используем тестовую БД")
    from sqlalchemy.ext.asyncio import create_async_engine
    TEST_DATABASE_URL = os.getenv(
        "DATABASE_URL",
        "postgresql+asyncpg://postgres:password@postgres-test:5432/postlink_test"
    )
    engine = create_async_engine(TEST_DATABASE_URL, echo=False, pool_pre_ping=True)
else:
    logger.info("🚀 Продакшен/разработка — используем основную БД")
    engine = production_engine


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("=" * 50)
    logger.info("🚀 Starting PostLink API")
    logger.info("=" * 50)
    yield
    logger.info("=" * 50)
    logger.info("🛑 Shutting down PostLink API")
    logger.info("=" * 50)
    await engine.dispose()
    logger.info("✅ DB connections closed")


app = FastAPI(
    title="PostLink API",
    description="Blog platform with live chat",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(LoggingMiddleware)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=settings.CORS_ALLOW_CREDENTIALS,
    allow_methods=settings.CORS_ALLOW_METHODS,
    allow_headers=settings.CORS_ALLOW_HEADERS,
    expose_headers=settings.CORS_EXPOSE_HEADERS,
)

app.include_router(auth_router)
app.include_router(posts_router)
app.include_router(user_router)
app.include_router(comment_router)
app.include_router(notifications_router)
app.include_router(oauth_router)

# [FIX 1.1] WebSocket подключён через include_router из websocket/routes.py.
# Дублирующий @app.websocket декоратор удалён.
app.include_router(websocket_router)

logger.info("🔌 All routes connected")


@app.get("/health")
async def health_check():
    return {"status": "healthy", "testing": IS_TESTING}
