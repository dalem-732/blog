# src/core/redis.py
from redis.asyncio import Redis
from src.core.config import settings
import os
import sys  # ← ЭТО ВАЖНО!

# Определяем окружение
IS_TESTING = os.getenv("ENVIRONMENT") == "test" or "pytest" in sys.modules

# В test-runner (docker-compose) REDIS_URL задаётся через env (redis-test:6379).
# Локальный pytest без env — fallback на localhost:6379.
if IS_TESTING:
    REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
    print(f"🔧 Тестовый режим: Redis на {REDIS_URL}")
else:
    REDIS_URL = settings.REDIS_URL
    print(f"🚀 Продакшн режим: Redis на {REDIS_URL}")

redis_client = Redis.from_url(
    REDIS_URL,
    encoding="utf-8",
    decode_responses=True
)


async def get_redis() -> Redis:
    """Dependency для получения Redis клиента"""
    return redis_client