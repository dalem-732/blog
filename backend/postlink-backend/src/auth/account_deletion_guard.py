from fastapi import HTTPException

from src.core.redis import redis_client

MAX_DELETION_ATTEMPTS = 5
DELETION_BLOCK_TTL = 3600  # 1 час — как у login


def _user_key(user_id: str) -> str:
    return f"account_deletion_attempts:user:{user_id}"


def _ip_key(ip: str) -> str:
    return f"account_deletion_attempts:ip:{ip}"


async def check_deletion_brute_force(user_id: str, ip: str) -> None:
    """Поднимает 429, если user_id или IP превысили лимит попыток удаления."""
    user_attempts = await redis_client.get(_user_key(user_id))
    if user_attempts and int(user_attempts) >= MAX_DELETION_ATTEMPTS:
        raise HTTPException(
            status_code=429,
            detail="Too many account deletion attempts. Please try again in an hour.",
        )

    ip_attempts = await redis_client.get(_ip_key(ip))
    if ip_attempts and int(ip_attempts) >= MAX_DELETION_ATTEMPTS:
        raise HTTPException(
            status_code=429,
            detail="Too many account deletion attempts. Please try again in an hour.",
        )


async def record_deletion_failed_attempt(user_id: str, ip: str) -> None:
    """Инкрементирует счётчики после неверного пароля."""
    user_key = _user_key(user_id)
    ip_key = _ip_key(ip)

    await redis_client.incr(user_key)
    await redis_client.expire(user_key, DELETION_BLOCK_TTL)

    await redis_client.incr(ip_key)
    await redis_client.expire(ip_key, DELETION_BLOCK_TTL)


async def clear_deletion_attempts(user_id: str, ip: str) -> None:
    """Сбрасывает счётчики после успешного удаления."""
    await redis_client.delete(_user_key(user_id), _ip_key(ip))


async def reset_all_deletion_rate_limits() -> None:
    """Сброс всех счётчиков удаления аккаунта (для тестов и dev)."""
    keys = [key async for key in redis_client.scan_iter("account_deletion_attempts:*")]
    if keys:
        await redis_client.delete(*keys)
