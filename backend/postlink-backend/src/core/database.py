from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase

from src.core.config import settings


engine = create_async_engine(
    settings.DATABASE_URL,
    echo=settings.DEBUG,
    pool_pre_ping=True,
    pool_size=20,
    max_overflow=40
)

AsyncSessionLocal = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False
)


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncSession:
    """Dependency для получения сессии БД"""
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()


def get_session_factory():
    """
    [FIX] Переопределяемая в тестах фабрика сессий для WebSocket-кода.

    Depends(get_db) резолвится FastAPI один раз при подключении и живёт
    столько же, сколько WS-соединение (потенциально часы) — держать одну
    AsyncSession открытой всё это время плохая идея (пул соединений,
    протухшие транзакции). Поэтому WS-хендлеры открывают короткие сессии
    на каждую операцию через AsyncSessionLocal() напрямую — но раньше это
    были ЖЁСТКО захардкоженные вызовы, которые app.dependency_overrides
    в тестах не видел вообще: WS-тесты подключались к реальному
    settings.DATABASE_URL, а не к postgres-test.

    Теперь WS-эндпоинт получает эту фабрику через Depends (единственный
    раз, при подключении — САМ вызов Depends переопределяем в тестах),
    и дальше сам вызывает её на каждую операцию — как раньше вызывал
    AsyncSessionLocal() напрямую, только теперь тестируемо.
    """
    return AsyncSessionLocal