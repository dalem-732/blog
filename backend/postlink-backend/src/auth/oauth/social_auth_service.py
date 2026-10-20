# src/auth/oauth/social_auth_service.py
"""
Service слой social auth: create-or-login по таблице решений из issue
"social auth: Подготовка backend-каркаса (1/4)".

Выпуск сессии (cookies) НЕ выполняется в этом модуле — только решение
"кто пользователь / есть ли ошибка". Cookies собираются в routes/oauth.py
непосредственно на объекте RedirectResponse перед возвратом — это
принципиально важно (см. docstring issue_session_cookies в oauth.py):
FastAPI/Starlette не переносят cookies с отдельного Response, внедрённого
через Depends, если роут в итоге возвращает другой объект Response
(см. fastapi/fastapi#2452, #4535).

Правила create-or-login (из issue, дословно):
  1. Найти identity по (provider, provider_user_id) → логин существующего.
  2. Иначе, если email совпал с существующим пользователем →
     автолинковка identity, is_verified=true, логин.
     [ИЗВЕСТНЫЙ РИСК — см. docstring ниже]
  3. Иначе создать нового пользователя: is_verified=true, password_hash=null.
  4. Яндекс без email → error provider_email_required, юзер не создаётся.
  5. VK без email → pending: профиль сохраняется в Redis
     (oauth_pending:{token}, TTL 15 мин), редирект на complete-email;
     завершение — complete_pending_with_email() ниже (issue #43).
"""
import json
import logging
import re
import secrets
import string
from dataclasses import dataclass
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.exc import IntegrityError

from src.core.redis import redis_client
from src.crud.user import user_crud
from src.crud.social_identity import social_identity_crud
from src.schemas.social_auth import OAuthUserInfo, SocialCallbackErrorCode
from src.models.user import User

logger = logging.getLogger(__name__)

# issue #43, п.1: Redis oauth_pending:{token}, TTL 15 мин, одноразовый.
_OAUTH_PENDING_TTL_SECONDS = 15 * 60


def _oauth_pending_key(token: str) -> str:
    return f"oauth_pending:{token}"


@dataclass
class SocialAuthResult:
    """
    Результат create-or-login. Ровно один из трёх исходов:
      - user is not None       → успех, роут сам выпускает сессию
      - error_code is not None → редиректить на SPA с этим кодом
      - pending_token is not None → VK без email, заглушка контракта для #43
    """
    user: Optional[User] = None
    error_code: Optional[SocialCallbackErrorCode] = None
    pending_token: Optional[str] = None


def _generate_username_candidate(user_info: OAuthUserInfo) -> str:
    """
    Сгенерировать кандидата на username по display_name/email профиля,
    приведённого к правилам валидации (см. schemas/user.py):
    3-30 символов, только [a-zA-Z0-9_.], не начинается/заканчивается
    на "." или "_", без "..'/"__".

    Не гарантирует уникальность — за это отвечает _ensure_unique_username.
    """
    source = user_info.display_name or (user_info.email or "").split("@")[0] or "user"

    # Транслитерация не выполняется намеренно (вне скоупа #41) — просто
    # выкидываем всё, что не входит в разрешённый набор символов.
    cleaned = re.sub(r"[^a-zA-Z0-9_.]", "", source)
    cleaned = re.sub(r"\.{2,}", ".", cleaned)
    cleaned = re.sub(r"_{2,}", "_", cleaned)
    cleaned = cleaned.strip("._")

    if len(cleaned) < 3:
        # Профиль не дал ничего пригодного (например только кириллица
        # без транслитерации) — используем provider как базу.
        cleaned = f"{user_info.provider.value}user"

    return cleaned[:24]  # оставляем запас под суффикс уникальности (см. ниже)


async def _ensure_unique_username(db: AsyncSession, candidate: str) -> str:
    """
    Добавляет числовой суффикс, пока username не станет уникальным.
    Ограничение на 20 попыток — если провал, используем полностью
    случайный username (не должно происходить в норме, но защищает
    от теоретического бесконечного цикла при коллизии).
    """
    username = candidate
    for attempt in range(20):
        existing = await user_crud.get_by_username(db, username)
        if not existing:
            return username
        suffix = str(attempt + 1)
        username = f"{candidate[:30 - len(suffix)]}{suffix}"

    random_suffix = "".join(secrets.choice(string.digits) for _ in range(6))
    return f"user{random_suffix}"


async def create_or_login(db: AsyncSession, user_info: OAuthUserInfo) -> SocialAuthResult:
    """
    Основная логика каркаса — реализует таблицу решений из issue дословно.
    Не имеет побочных эффектов по HTTP (cookies/response) — только БД
    и возврат результата. Роут (routes/oauth.py) сам решает, как выпустить
    сессию на основе result.user.
    """
    provider_value = user_info.provider.value

    # ── Шаг 1: identity уже существует → логин существующего пользователя ──
    existing_identity = await social_identity_crud.get_by_provider_and_provider_user_id(
        db, provider=provider_value, provider_user_id=user_info.provider_user_id
    )
    if existing_identity:
        user = await user_crud.get_by_id(db, existing_identity.user_id)
        if not user:
            # Данные рассинхронизировались (identity есть, юзера нет) —
            # не должно происходить при корректном ondelete=CASCADE,
            # но на всякий случай не роняем сервер, а возвращаем конфликт.
            logger.error(
                "social_identity %s references nonexistent user_id %s",
                existing_identity.id, existing_identity.user_id,
            )
            return SocialAuthResult(error_code=SocialCallbackErrorCode.account_conflict)

        logger.info("Social login (existing identity): user=%s provider=%s", user.id, provider_value)
        return SocialAuthResult(user=user)

    # ── Шаг 4/5: провайдер не отдал email ───────────────────────────────
    if not user_info.email:
        if user_info.provider.value == "yandex":
            # Яндекс без email → не создаём пользователя, редирект на error.
            logger.info("Yandex OAuth without email — rejecting per SRS")
            return SocialAuthResult(error_code=SocialCallbackErrorCode.provider_email_required)

        if user_info.provider.value == "vk":
            # issue #43: полноценная pending-логика. Сохраняем ВЕСЬ уже
            # полученный от VK профиль (кроме email — его ещё нет), чтобы
            # при POST /auth/oauth/vk/complete-email не делать повторный
            # проброс к VK — просто объединить с email, который введёт
            # пользователь на форме SPA, и снова прогнать через
            # create_or_login (тот же путь, что и обычный happy path).
            pending_token = secrets.token_urlsafe(32)
            pending_payload = {
                "provider": user_info.provider.value,
                "provider_user_id": user_info.provider_user_id,
                "display_name": user_info.display_name,
                "avatar_url": user_info.avatar_url,
            }
            await redis_client.set(
                _oauth_pending_key(pending_token),
                json.dumps(pending_payload),
                ex=_OAUTH_PENDING_TTL_SECONDS,
            )
            logger.info("VK OAuth without email — pending token issued")
            return SocialAuthResult(pending_token=pending_token)

    # ── Шаг 2: email совпал с существующим пользователем → автолинковка ──
    #
    # [ИЗВЕСТНЫЙ РИСК, зафиксировано по решению команды]
    # Автолинковка выполняется БЕЗ подтверждения владения почтой со
    # стороны пользователя PostLink. Если атакующий способен создать
    # аккаунт в Яндексе/VK на чужой email (не всегда возможно — зависит
    # от провайдера и наличия проверки владения почтой на ИХ стороне),
    # он может через social auth залогиниться в существующий аккаунт
    # PostLink, привязанный к этому email, не зная пароля от него.
    # Решение принято командой как стандартный паттерн для MVP;
    # зафиксировать в трекере отдельным пунктом техдолга/риска,
    # не блокирующим этот issue.
    existing_user = await user_crud.get_by_email_or_none(db, user_info.email)
    if existing_user:
        try:
            await social_identity_crud.create(
                db,
                user_id=existing_user.id,
                provider=provider_value,
                provider_user_id=user_info.provider_user_id,
            )
        except IntegrityError:
            # [FIX замечание ревью] Гонка: два одновременных callback с
            # одинаковым (provider, provider_user_id) — оба прошли шаг 1
            # (get_by_provider_and_provider_user_id ничего не нашёл),
            # оба дошли сюда, второй INSERT падает на UNIQUE constraint.
            # CRUD уже делает rollback внутри себя — здесь только
            # превращаем исключение в понятный результат, не даём
            # необработанному 500 всплыть в роут.
            logger.warning(
                "Concurrent identity creation race (auto-link): provider=%s provider_user_id=%s",
                provider_value, user_info.provider_user_id,
            )
            return SocialAuthResult(error_code=SocialCallbackErrorCode.account_conflict)

        if not existing_user.is_verified:
            await user_crud.verify_email(db, existing_user)

        logger.info(
            "Social auto-link: user=%s provider=%s (email matched existing account)",
            existing_user.id, provider_value,
        )
        return SocialAuthResult(user=existing_user)

    # ── Шаг 3: создать нового пользователя ──────────────────────────────
    username_candidate = _generate_username_candidate(user_info)
    username = await _ensure_unique_username(db, username_candidate)

    new_user = await user_crud.create_social_user(
        db, email=user_info.email, username=username, avatar_url=user_info.avatar_url
    )
    try:
        await social_identity_crud.create(
            db,
            user_id=new_user.id,
            provider=provider_value,
            provider_user_id=user_info.provider_user_id,
        )
    except IntegrityError:
        # [FIX замечание ревью] Та же гонка, что и в ветке автолинковки
        # выше — два одновременных callback с одним provider_user_id.
        # Здесь ситуация чуть хуже: new_user уже создан в БД до этой
        # точки. Оставляем пользователя как есть (без привязанной
        # identity) — не удаляем его в рамках этого фикса, чтобы не
        # рисковать потерять данные при столь редком race condition;
        # пользователь просто останется без OAuth-привязки и сможет
        # позже задать пароль через set-password. Возвращаем conflict,
        # чтобы вызывающий callback не считал это успехом.
        logger.warning(
            "Concurrent identity creation race (new user): provider=%s provider_user_id=%s",
            provider_value, user_info.provider_user_id,
        )
        return SocialAuthResult(error_code=SocialCallbackErrorCode.account_conflict)

    logger.info(
        "Social auth: new user created — user=%s provider=%s username=%s",
        new_user.id, provider_value, username,
    )
    return SocialAuthResult(user=new_user)


async def complete_pending_with_email(db: AsyncSession, token: str, email: str) -> SocialAuthResult:
    """
    issue #43, п.4: POST /auth/oauth/vk/complete-email — пользователь
    подтвердил свой email через HTML-форму на SPA (VK его не отдал).

    Issue дословно: "после успешного submit token удаляется" — значит
    НЕ сразу при чтении, а только когда create_or_login ниже реально
    отработал успешно. Если попытка не удалась (например, редкая гонка
    с одновременным вторым callback по тому же provider_user_id —
    account_conflict), token остаётся валидным до истечения своего TTL,
    и пользователь может пересабмитить форму, не проходя весь OAuth-флоу
    у VK заново.
    """
    pending_key = _oauth_pending_key(token)
    raw = await redis_client.get(pending_key)
    if not raw:
        logger.info("VK complete-email: token not found or expired")
        return SocialAuthResult(error_code=SocialCallbackErrorCode.pending_token_expired)

    try:
        pending_payload = json.loads(raw)
    except (TypeError, ValueError):
        logger.error("VK complete-email: corrupted pending payload for token")
        # Испорченные данные не восстановить повторным сабмитом — удаляем.
        await redis_client.delete(pending_key)
        return SocialAuthResult(error_code=SocialCallbackErrorCode.pending_token_expired)

    user_info = OAuthUserInfo(
        provider=pending_payload["provider"],
        provider_user_id=pending_payload["provider_user_id"],
        email=email,
        display_name=pending_payload.get("display_name"),
        avatar_url=pending_payload.get("avatar_url"),
    )
    result = await create_or_login(db, user_info)

    if result.error_code is None:
        # Успешный submit — token одноразовый, дальше не нужен.
        await redis_client.delete(pending_key)

    return result
