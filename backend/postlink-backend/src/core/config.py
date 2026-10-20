from botocore.client import Config
from typing import List, Optional
from pydantic_settings import BaseSettings, SettingsConfigDict
from pathlib import Path
from dotenv import load_dotenv
from pydantic import Field
from urllib.parse import urlparse
from typing import Optional
import boto3
import os

# ========== ЯВНАЯ ЗАГРУЗКА .env В os.environ ==========
env_path = Path(__file__).parent.parent.parent / ".env"
if env_path.exists():
    load_dotenv(env_path, override=True)
    print(f"✅ Загружен .env из {env_path}")
    print(f"   SECRET_KEY: {os.getenv('SECRET_KEY', 'NOT FOUND')[:5]}...")
    print(f"   JWT_SECRET_KEY: {os.getenv('JWT_SECRET_KEY', 'NOT FOUND')[:5]}...")
else:
    print(f"❌ .env не найден по пути {env_path}")

# ========== КЛАСС НАСТРОЕК ==========
class Settings(BaseSettings):
    # Application
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    SECRET_KEY: str

    # Logging
    LOG_LEVEL: str = "INFO"
    SENTRY_DSN: Optional[str] = None

    # CORS
    CORS_ORIGINS: List[str] = ["http://localhost:3000"]
    CORS_ALLOW_CREDENTIALS: bool = True
    CORS_ALLOW_METHODS: List[str] = ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"]
    CORS_ALLOW_HEADERS: List[str] = ["*"]
    CORS_EXPOSE_HEADERS: List[str] = ["*"]

    # Database
    POSTGRES_USER: str = "postgres"
    POSTGRES_PASSWORD: str = "password"
    POSTGRES_DB: str = "postlink"
    POSTGRES_HOST: str = "localhost"
    POSTGRES_PORT: int = 5432

    @property
    def DATABASE_URL(self) -> str:
        return f"postgresql+asyncpg://{self.POSTGRES_USER}:{self.POSTGRES_PASSWORD}@{self.POSTGRES_HOST}:{self.POSTGRES_PORT}/{self.POSTGRES_DB}"

    # Redis
    REDIS_URL: str = "redis://redis:6379/0"
    REDIS_CACHE_TTL: int = 3600

    # MinIO/S3
    MINIO_ENDPOINT: str = "minio:9000"
    MINIO_PUBLIC_ENDPOINT: str = ""
    MINIO_ACCESS_KEY: str = "minioadmin"
    MINIO_SECRET_KEY: str = "minioadmin"
    MINIO_BUCKET_NAME: str = "postlink"
    MINIO_SECURE: bool = False

    # JWT
    JWT_SECRET_KEY: str
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30

    # Email (единый блок)
    SMTP_HOST: str = "smtp.gmail.com"  # используем SMTP_HOST везде
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    EMAIL_FROM: str = "noreply@postlink.dev"
    SUPPORT_EMAIL: str = "support@postlink.dev"
    FRONTEND_URL: str = "http://localhost:3000"

    # ── Social auth (issue #41) ──────────────────────────────────────
    # Реальные значения — только в .env, не в репозитории (см. .env.example).
    # Пустая строка по умолчанию: каркас (mock-адаптеры) работает без них;
    # обязательны только когда подключается реальный provider (#42, #43).
    YANDEX_OAUTH_CLIENT_ID: str = ""
    YANDEX_OAUTH_CLIENT_SECRET: str = ""
    VK_OAUTH_CLIENT_ID: str = ""
    VK_OAUTH_CLIENT_SECRET: str = ""

    # Публичный URL бэкенда — нужен для redirect_uri, который отправляется
    # провайдеру при обмене code на токен (Яндекс сверяет redirect_uri
    # с тем, что указан в настройках приложения — #44). В mock-каркасе
    # (#41) не требовался, т.к. mock-адаптер не делает реальных HTTP-вызовов.
    BACKEND_PUBLIC_URL: str = "http://localhost:8000"

    # TTL для OAuth state в Redis (защита от CSRF в OAuth-флоу).
    OAUTH_STATE_TTL_SECONDS: int = 600  # 10 минут — время на прохождение

    @property
    def MINIO_EXTERNAL_ENDPOINT(self) -> str:
        """
        Host[:port] в публичном URL объекта (без схемы).
        Внутренний S3-клиент сюда не ходит — только MINIO_ENDPOINT + MINIO_SECURE.

        Приоритет:
        1) MINIO_PUBLIC_ENDPOINT (хост API / CDN, без :9000)
        2) host из FRONTEND_URL + порт из MINIO_ENDPOINT (local docker)
        3) MINIO_ENDPOINT как есть
        """
        if self.MINIO_PUBLIC_ENDPOINT:
            raw = self.MINIO_PUBLIC_ENDPOINT.strip()
            if "://" in raw:
                parsed = urlparse(raw)
                return (parsed.netloc or parsed.path).rstrip("/")
            return raw.rstrip("/")

        frontend_host = urlparse(self.FRONTEND_URL).hostname
        minio_port = self.MINIO_ENDPOINT.split(":", 1)[1] if ":" in self.MINIO_ENDPOINT else "9000"
        if frontend_host:
            return f"{frontend_host}:{minio_port}"

        return self.MINIO_ENDPOINT

    @property
    def MINIO_PUBLIC_URL_SCHEME(self) -> str:
        """
        Схема для URL в браузере.

        Не равна MINIO_SECURE: в docker MinIO слушает HTTP, а публичный
        доступ идёт через TLS nginx. Иначе MINIO_SECURE=true ломает upload.
        """
        if self.MINIO_PUBLIC_ENDPOINT:
            scheme = urlparse(self.BACKEND_PUBLIC_URL).scheme
            if scheme in ("http", "https"):
                return scheme
            return "https"
        return "https" if self.MINIO_SECURE else "http"

    def minio_public_object_url(self, bucket_name: str, object_name: str) -> str:
        return (
            f"{self.MINIO_PUBLIC_URL_SCHEME}://{self.MINIO_EXTERNAL_ENDPOINT}"
            f"/{bucket_name}/{object_name}"
        )

    # Rate limiting
    RATE_LIMIT_REQUESTS: int = 100
    RATE_LIMIT_PERIOD: int = 60

    # AI Moderation (stretch)
    AI_MODERATION_ENABLED: bool = False
    AI_MODERATION_API_KEY: str = ""
    AI_MODERATION_API_URL: str = ""

    # Monitoring
    PROMETHEUS_ENABLED: bool = False

    model_config = SettingsConfigDict(
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    # Push Notifications
    VAPID_PUBLIC_KEY: str = ""
    VAPID_PRIVATE_KEY: str = ""

    @property
    def is_push_enabled(self) -> bool:
        """Проверяет, настроены ли push-уведомления"""
        return bool(self.VAPID_PUBLIC_KEY and self.VAPID_PRIVATE_KEY)

# Создаем экземпляр настроек
try:
    settings = Settings()
    print("✅ Settings успешно загружены!")
    print(f"   DATABASE_URL: {settings.DATABASE_URL}")
    print(f"   LOG_LEVEL: {settings.LOG_LEVEL}")
    print(f"   SENTRY_DSN: {'✅ настроен' if settings.SENTRY_DSN else '❌ не настроен'}")
except Exception as e:
    print(f"❌ Ошибка загрузки Settings: {e}")
    print("\n📌 Текущие переменные в os.environ:")
    print(f"   SECRET_KEY: {os.getenv('SECRET_KEY', 'NOT FOUND')}")
    print(f"   JWT_SECRET_KEY: {os.getenv('JWT_SECRET_KEY', 'NOT FOUND')}")
    raise