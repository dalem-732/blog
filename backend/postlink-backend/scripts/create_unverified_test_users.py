#!/usr/bin/env python3
"""
OPTIONAL DEV SCRIPT — не часть CI/CD и не обслуживается как прод-код.
Для ручной проверки конкретного сценария (resend confirmation, #87).

Создаёт N неподтверждённых тестовых пользователей (is_verified=false) для ручного теста resend confirmation (#87).

Запуск из контейнера backend:
  docker exec postlink_backend python scripts/create_unverified_test_users.py --count 1 --prefix resend87

Локально (хост → postgres на 5432):
  cd backend/postlink-backend
  POSTGRES_HOST=localhost POSTGRES_PORT=5432 python scripts/create_unverified_test_users.py --count 1
"""

from __future__ import annotations

import argparse
import asyncio
import sys
import uuid
from dataclasses import dataclass
from pathlib import Path

_ROOT = Path(__file__).resolve().parent.parent
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))

from src.core.database import AsyncSessionLocal  # noqa: E402
from src.crud.user import user_crud  # noqa: E402
from src.schemas.user import UserCreate  # noqa: E402

DEFAULT_PASSWORD = "TestResend87!$X"
DEFAULT_PREFIX = "resend87"


@dataclass
class CreatedUser:
    id: str
    username: str
    email: str
    password: str
    is_verified: bool


def _build_user_create(index: int, prefix: str, password: str) -> UserCreate:
    suffix = uuid.uuid4().hex[:8]
    username = f"{prefix}_{index:04d}_{suffix}"
    if len(username) > 30:
        username = f"{prefix[:8]}_{index:04d}_{suffix}"[:30]
    email = f"{prefix}_{index:04d}_{suffix}@example.com"
    return UserCreate(
        email=email,
        username=username,
        password=password,
        confirm_password=password,
        privacy_policy=True,
    )


async def create_unverified_users(
    count: int,
    prefix: str,
    password: str,
) -> list[CreatedUser]:
    created: list[CreatedUser] = []

    async with AsyncSessionLocal() as db:
        for i in range(1, count + 1):
            user_data = _build_user_create(i, prefix, password)
            user = await user_crud.create(db, user_data)
            created.append(
                CreatedUser(
                    id=str(user.id),
                    username=user.username,
                    email=user.email,
                    password=password,
                    is_verified=user.is_verified,
                )
            )

    return created


def _print_users(users: list[CreatedUser], out_file: Path | None) -> None:
    lines = ["id\tusername\temail\tpassword\tis_verified"]
    for u in users:
        lines.append(f"{u.id}\t{u.username}\t{u.email}\t{u.password}\t{u.is_verified}")

    text = "\n".join(lines)
    print(text)
    if out_file is not None:
        out_file.write_text(text + "\n", encoding="utf-8")
        print(f"\nСохранено: {out_file}", file=sys.stderr)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Создать неподтверждённых тестовых пользователей в БД PostLink.",
    )
    parser.add_argument(
        "--count",
        "-n",
        type=int,
        default=1,
        metavar="N",
        help="Сколько аккаунтов создать (>= 1, по умолчанию 1)",
    )
    parser.add_argument(
        "--prefix",
        default=DEFAULT_PREFIX,
        help=f"Префикс username/email (по умолчанию: {DEFAULT_PREFIX})",
    )
    parser.add_argument(
        "--password",
        default=DEFAULT_PASSWORD,
        help="Один пароль для всех созданных аккаунтов",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=None,
        help="Путь к TSV-файлу с учётными данными",
    )
    args = parser.parse_args()

    if args.count < 1:
        print("Ошибка: --count должен быть >= 1", file=sys.stderr)
        return 1

    try:
        users = asyncio.run(
            create_unverified_users(args.count, args.prefix, args.password)
        )
    except Exception as exc:
        print(f"Ошибка при создании пользователей: {exc}", file=sys.stderr)
        return 1

    print(f"Создано аккаунтов: {len(users)} (is_verified=false)", file=sys.stderr)
    _print_users(users, args.out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
