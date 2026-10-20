import asyncio
import os
from logging.config import fileConfig

from alembic import context
from sqlalchemy import pool
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import async_engine_from_config

from src.core.config import settings
from src.core.database import Base  # noqa: F401
from src.models.user import User, UserRole  # noqa: F401
from src.models.post import Post  # noqa: F401
from src.models.comment import Comment  # noqa: F401
from src.models.like import Like  # noqa: F401
from src.models.emailverification import EmailVerification  # noqa: F401
from src.models.passwordreset import PasswordReset  # noqa: F401
from src.models.push_subscription import PushSubscription  # noqa: F401
from src.models.saved_post import SavedPost  # noqa: F401
from src.models.notification import Notification  # noqa: F401
from src.models.login_history import LoginHistory  # noqa: F401
from src.models.social_identity import SocialIdentity  # noqa: F401

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata

database_url = os.getenv("DATABASE_URL") or settings.DATABASE_URL
config.set_main_option("sqlalchemy.url", database_url)


def run_migrations_offline() -> None:
    """
    Offline-режим: генерирует SQL-скрипт без подключения к БД.
    Запуск: alembic upgrade head --sql
    """
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    context.configure(connection=connection, target_metadata=target_metadata)
    with context.begin_transaction():
        context.run_migrations()


async def run_async_migrations() -> None:
    """Online-режим: подключается к БД и применяет миграции."""
    connectable = async_engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)
    await connectable.dispose()


def run_migrations_online() -> None:
    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
