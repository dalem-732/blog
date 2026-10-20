import logging
import sys
from typing import Optional
import sentry_sdk
from sentry_sdk.integrations.logging import LoggingIntegration
from src.core.config import settings


def setup_logging():
    """Настройка логирования для приложения"""

    # Базовое логирование
    # [FIX] Раньше был ещё logging.FileHandler('postlink.log') — падал
    # PermissionError при монтировании ./postlink-backend:/app как volume:
    # относительный путь резолвился в /app (примонтированную с хоста
    # директорию кода), где у процесса контейнера не всегда есть права
    # на запись (зависит от UID контейнера vs владельца папки на хосте —
    # разное поведение на разных ОС/окружениях разработчиков).
    #
    # Файловый лог внутри контейнера и так дублирует то, что уже даёт
    # `docker compose logs -f backend` (stdout собирается движком Docker
    # автоматически), а WARNING+ дополнительно уходит в Sentry
    # (см. setup_sentry() ниже) — стандартный канал алертинга. Третий
    # канал (файл на диске) не даёт дополнительной ценности взамен
    # инфраструктурной хрупкости, которую он вносит.
    logging.basicConfig(
        level=getattr(logging, settings.LOG_LEVEL),
        format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
        handlers=[
            logging.StreamHandler(sys.stdout),
        ]
    )

    # Уровни для разных модулей
    logging.getLogger('uvicorn').setLevel(logging.WARNING)
    logging.getLogger('uvicorn.access').setLevel(logging.WARNING)
    logging.getLogger('sqlalchemy.engine').setLevel(logging.WARNING)

    logger = logging.getLogger(__name__)
    logger.info(f"Logging configured with level: {settings.LOG_LEVEL}")

    return logger


def setup_sentry():
    """Настройка Sentry для мониторинга ошибок"""
    if not settings.SENTRY_DSN:
        logging.getLogger(__name__).warning("SENTRY_DSN not configured - Sentry disabled")
        return

    # Sentry логирование
    sentry_logging = LoggingIntegration(
        level=logging.INFO,  # Ловить info и выше
        event_level=logging.WARNING   # Отправлять error и critical как события
    )

    sentry_sdk.init(
        dsn=settings.SENTRY_DSN,
        environment=settings.ENVIRONMENT,
        integrations=[sentry_logging],
        traces_sample_rate=1.0 if settings.DEBUG else 0.2,
        profiles_sample_rate=0.5,
        send_default_pii=True,  # Для логирования пользовательских данных
    )

    logging.getLogger(__name__).info(f"Sentry initialized for environment: {settings.ENVIRONMENT}")


# Логгер для приложения
app_logger = logging.getLogger("postlink")