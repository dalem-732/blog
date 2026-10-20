# src/routes/oauth.py
"""
OAuth-каркас social auth (issue "social auth: Подготовка backend-каркаса").

Роуты вынесены отдельно от routes/auth.py (email/password auth) —
разные концерны, разный жизненный цикл (auth.py уже большой файл).
Подключается в main.py тем же способом, что и остальные роутеры.
"""
import logging
import secrets
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Form
from fastapi.responses import RedirectResponse
from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.database import get_db
from src.core.config import settings
from src.core.redis import redis_client
from src.auth.jwt import AuthService
from src.auth.oauth.registry import get_oauth_adapter
from src.auth.oauth.social_auth_service import create_or_login, complete_pending_with_email
from src.schemas.social_auth import SocialCallbackErrorCode
from src.models.user import User

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/auth/oauth", tags=["Social Auth"])


def _oauth_state_key(state: str) -> str:
    return f"oauth_state:{state}"


def _error_redirect(code: SocialCallbackErrorCode) -> RedirectResponse:
    return RedirectResponse(
        url=f"{settings.FRONTEND_URL}/auth/social/callback?status=error&code={code.value}",
        status_code=302,
    )


def _issue_session_redirect(user: User) -> RedirectResponse:
    """
    Собрать успешный redirect на SPA и выпустить сессию PostLink —
    те же имена cookies/max_age/флаги, что и в POST /auth/login.

    [ВАЖНО] Cookies устанавливаются НАПРЯМУЮ на объекте RedirectResponse,
    который затем возвращается из роута — НЕ на отдельном Response,
    внедрённом через Depends(). Известное поведение FastAPI/Starlette:
    cookies, установленные на response-параметре из Depends, не переносятся
    в финальный ответ, если роут возвращает другой объект Response
    (см. fastapi/fastapi#2452, #4535 — открытые issue, подтверждающие
    эту проблему; #7077 — рекомендованный обход: ставить cookie прямо
    на возвращаемом объекте).
    """
    redirect = RedirectResponse(
        url=f"{settings.FRONTEND_URL}/auth/social/callback?status=success",
        status_code=302,
    )

    access_token = AuthService.create_access_token({"sub": str(user.id)})
    refresh_token = AuthService.create_refresh_token({"sub": str(user.id)})

    redirect.set_cookie(
        key="access_token",
        value=access_token,
        httponly=True,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        secure=settings.ENVIRONMENT == "production",
        samesite="lax",
    )
    redirect.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60,
        secure=settings.ENVIRONMENT == "production",
        samesite="lax",
    )
    return redirect


@router.get("/{provider}/start")
async def oauth_start(provider: str):
    """
    Начало OAuth-флоу — редирект на страницу авторизации провайдера.

    state генерируется здесь и сохраняется в Redis с TTL — стандартная
    защита от CSRF в OAuth (проверяется в callback, что state реально
    был выпущен этим сервером и не использован повторно).
    """
    adapter = get_oauth_adapter(provider)
    if not adapter:
        raise HTTPException(status_code=404, detail="Unknown OAuth provider")

    state = secrets.token_urlsafe(32)
    await redis_client.set(_oauth_state_key(state), provider, ex=settings.OAUTH_STATE_TTL_SECONDS)

    authorize_url = await adapter.build_authorize_url(state)
    return RedirectResponse(url=authorize_url, status_code=302)


@router.get("/{provider}/callback")
async def oauth_callback(
    provider: str,
    code: str,
    state: str,
    device_id: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
):
    """
    Callback после авторизации у провайдера. Обменивает code на профиль
    пользователя (через adapter), выполняет create-or-login, выпускает
    сессию PostLink (те же cookies, что и обычный логин) и редиректит
    на SPA с результатом.

    device_id — специфика VK ID (issue #43): провайдер добавляет его в
    query своего callback-редиректа сам, обязателен для обмена code на
    токен именно у VK. Яндекс его не передаёт, параметр опционален.

    Redirect-контракт (зафиксирован для frontend#112/#116):
      success: {FRONTEND_URL}/auth/social/callback?status=success
      error:   {FRONTEND_URL}/auth/social/callback?status=error&code=<code>
      VK pending (issue #43):
               {FRONTEND_URL}/auth/social/complete-email?token=<token>
    """
    adapter = get_oauth_adapter(provider)
    if not adapter:
        raise HTTPException(status_code=404, detail="Unknown OAuth provider")

    # ── Проверка state — защита от CSRF ────────────────────────────────
    state_key = _oauth_state_key(state)
    stored_provider = await redis_client.get(state_key)
    # [FIX] redis_client создан с decode_responses=True (см. core/redis.py) —
    # .get() уже возвращает str, не bytes. Вызов .decode() на строке
    # бросал AttributeError на КАЖДОМ валидном state → 500 на любом
    # успешном OAuth callback. Сравниваем строки напрямую.
    if not stored_provider or stored_provider != provider:
        # [ЗАМЕЧАНИЕ ревью] Семантически невалидный/истёкший state — это
        # CSRF/state-ошибка, не "конфликт аккаунта". Используем один
        # generic-код account_conflict для MVP (SPA показывает одно и то же
        # сообщение "что-то пошло не так, попробуйте снова" в обоих случаях).
        # Отдельный SocialCallbackErrorCode для state-ошибок — кандидат на
        # будущее улучшение отладки, не блокирует #41.
        logger.warning("OAuth callback with invalid/expired state: provider=%s", provider)
        return _error_redirect(SocialCallbackErrorCode.account_conflict)

    # State одноразовый — удаляем сразу после проверки, повторное
    # использование того же state (replay) не пройдёт.
    await redis_client.delete(state_key)

    # ── Обмен code на профиль (реальные вызовы: #42 Яндекс, #43 VK) ──
    try:
        user_info = await adapter.exchange_code_for_user_info(code, state, device_id=device_id)
    except Exception:
        logger.exception("Failed to exchange OAuth code for user info: provider=%s", provider)
        return _error_redirect(SocialCallbackErrorCode.account_conflict)

    result = await create_or_login(db, user_info)

    if result.error_code:
        return _error_redirect(result.error_code)

    if result.pending_token:
        # VK без email — пользователь донесёт email через HTML-форму
        # на SPA, см. POST /{provider}/complete-email ниже.
        return RedirectResponse(
            url=f"{settings.FRONTEND_URL}/auth/social/complete-email?token={result.pending_token}",
            status_code=302,
        )

    return _issue_session_redirect(result.user)


@router.post("/vk/complete-email")
async def vk_complete_email(
    token: str = Form(...),
    email: str = Form(...),
    db: AsyncSession = Depends(get_db),
):
    """
    issue #43, п.4: HTML form POST (application/x-www-form-urlencoded) —
    пользователь VK без email в профиле вводит его вручную на SPA.

    CSRF: единственная защита — одноразовый token из pending (issue,
    явно оговорено: "отдельный CSRF-field не добавляем"). Токен
    выдаётся только этому же браузеру на предыдущем шаге (callback);
    удаляется из Redis только при УСПЕШНОМ завершении (см. docstring
    complete_pending_with_email) — неудачная попытка (например,
    account_conflict) не сжигает token, пользователь может пересабмитить
    форму без повторного прохождения OAuth-флоу у VK.

    email принимается как сырая строка (Form), не EmailStr: последний
    провалидировался бы на уровне FastAPI ДО входа в функцию и ответил
    бы сырым 422 JSON — неприемлемо для обычной HTML-формы, где браузер
    ожидает редирект, а не JSON-блок на весь экран. Валидируем вручную
    и на невалидный формат отвечаем тем же error-редиректом, что и на
    остальные ошибки этого флоу.

    Ответ — всегда HTTP redirect (302), не JSON: это обычная HTML-форма,
    submit которой браузер выполняет полной навигацией страницы, а не
    через fetch/AJAX.
    """
    try:
        TypeAdapter(EmailStr).validate_python(email)
    except ValidationError:
        logger.info("VK complete-email: invalid email format submitted")
        return _error_redirect(SocialCallbackErrorCode.pending_token_expired)

    result = await complete_pending_with_email(db, token, email)

    if result.error_code:
        return _error_redirect(result.error_code)

    return _issue_session_redirect(result.user)
