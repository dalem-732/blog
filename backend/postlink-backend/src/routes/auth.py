from fastapi import Depends, HTTPException, Response, BackgroundTasks, APIRouter, Cookie, \
    Request, Body
from fastapi.security import OAuth2PasswordRequestForm
from email.message import EmailMessage
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from jinja2 import Environment, FileSystemLoader, select_autoescape
from pathlib import Path
from src.core.database import get_db
from src.crud.user import user_crud
from src.crud.login_history import login_history_crud
from src.schemas.user import UserCreate, UserResponse, SetPasswordForSocialUser
from src.auth.dependencies import require_current_user
from src.schemas.token import EmailBody, PasswordResetConfirm, Token
from src.schemas.validators import validate_email_tz, validate_password_length
from src.auth.jwt import AuthService
from src.core.config import settings
from src.models.emailverification import EmailVerification
from src.models.user import User
from datetime import timedelta, datetime, timezone
import aiosmtplib
import logging
from src.core.redis import redis_client  # [FIX 2.5] используем общий пул

logger = logging.getLogger(__name__)
router = APIRouter()

# ─────────────────────────────────────────────
# [FIX 2.5] Брутфорс-защита через Redis
# ─────────────────────────────────────────────
MAX_LOGIN_ATTEMPTS = 5
LOGIN_BLOCK_TTL = 3600  # 1 час

# [FIX issue #48] Брутфорс-защита на сброс пароля — отдельный лимит от логина.
# ТЗ: "до 5 попыток в сутки для одного Email/IP, при превышении — блокировка
# на 24 часа, HTTP 429".
MAX_RESET_ATTEMPTS = 5
RESET_BLOCK_TTL = 86400  # 24 часа

TEMPLATES_DIR = Path(__file__).parent.parent / "templates"
env = Environment(
    loader=FileSystemLoader(TEMPLATES_DIR),
    autoescape=select_autoescape(["html", "xml"])
)


async def _check_brute_force(ip: str) -> None:
    """Поднимает 429, если IP превысил лимит попыток."""
    key = f"login_attempts:{ip}"
    attempts = await redis_client.get(key)
    if attempts and int(attempts) >= MAX_LOGIN_ATTEMPTS:
        raise HTTPException(
            status_code=429,
            detail="Слишком много попыток входа. Повторите через час."
        )


async def _record_failed_attempt(ip: str) -> None:
    """Инкрементирует счётчик неудачных попыток с TTL 1 час."""
    key = f"login_attempts:{ip}"
    await redis_client.incr(key)
    await redis_client.expire(key, LOGIN_BLOCK_TTL)


async def _clear_attempts(ip: str) -> None:
    """Сбрасывает счётчик после успешного входа."""
    await redis_client.delete(f"login_attempts:{ip}")


async def _check_reset_brute_force(email: str, ip: str) -> None:
    """
    [FIX issue #48] Поднимает 429, если email ИЛИ ip превысили лимит
    попыток сброса пароля. Два отдельных ключа — email и IP —
    чтобы лимит нельзя было обойти сменой одного из двух признаков.
    """
    email_key = f"reset_attempts:email:{email.lower()}"
    ip_key = f"reset_attempts:ip:{ip}"

    email_attempts = await redis_client.get(email_key)
    if email_attempts and int(email_attempts) >= MAX_RESET_ATTEMPTS:
        raise HTTPException(
            status_code=429,
            detail="Слишком много попыток сброса пароля. Повторите через 24 часа."
        )

    ip_attempts = await redis_client.get(ip_key)
    if ip_attempts and int(ip_attempts) >= MAX_RESET_ATTEMPTS:
        raise HTTPException(
            status_code=429,
            detail="Слишком много попыток сброса пароля. Повторите через 24 часа."
        )


async def _record_reset_attempt(email: str, ip: str) -> None:
    """
    Инкрементирует оба счётчика (email и IP) с TTL 24 часа.
    Вызывается на КАЖДЫЙ запрос сброса, независимо от того, существует
    ли email в системе — иначе можно было бы через факт отсутствия
    инкремента угадать, зарегистрирован ли email (та же логика уже
    защищена одинаковым ответом ниже, но лимит должен работать всегда).
    """
    email_key = f"reset_attempts:email:{email.lower()}"
    ip_key = f"reset_attempts:ip:{ip}"

    await redis_client.incr(email_key)
    await redis_client.expire(email_key, RESET_BLOCK_TTL)

    await redis_client.incr(ip_key)
    await redis_client.expire(ip_key, RESET_BLOCK_TTL)


def _render_and_send_email(
        to_email: str,
        subject: str,
        template_name: str,
        context: dict,
        background_tasks: BackgroundTasks
) -> None:
    """Рендерит HTML/plain шаблоны и ставит multipart EmailMessage в очередь отправки."""
    try:
        html_content = env.get_template(f"{template_name}.html").render(context)
    except Exception as e:
        logger.error(f"Failed to render HTML template {template_name}: {e}")
        html_content = None

    try:
        txt_content = env.get_template(f"{template_name}.txt").render(context)
    except Exception as e:
        logger.error(f"Failed to render plain template {template_name}: {e}")
        txt_content = ""

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = settings.EMAIL_FROM
    msg["To"] = to_email
    msg.set_content(txt_content or "Please view this email in a client that supports HTML.")
    if html_content:
        msg.add_alternative(html_content, subtype="html")

    background_tasks.add_task(send_email, msg)


async def _handle_login_history_and_notify(
        user: User,
        client_ip: str,
        user_agent: str,
        background_tasks: BackgroundTasks,
        db: AsyncSession,
) -> None:
    """Сохраняет вход в login_history; при новом user_agent шлёт security-email."""
    is_new_device = not await login_history_crud.has_known_device(db, user.id, user_agent)
    await login_history_crud.record_login(db, user.id, client_ip, user_agent)

    if not is_new_device:
        return

    sign_in_time = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    context = {
        "sign_in_time": sign_in_time,
        "ip_address": client_ip,
        "user_agent": user_agent,
        "frontend_url": settings.FRONTEND_URL,
        "support_email": settings.SUPPORT_EMAIL,
        "year": datetime.now().year,
        "subject": "New sign-in to your PostLink account",
    }
    try:
        _render_and_send_email(
            to_email=user.email,
            subject="New sign-in to your PostLink account",
            template_name="new_device_signin",
            context=context,
            background_tasks=background_tasks,
        )
    except Exception as e:
        logger.error(f"Failed to schedule new-device email for {user.email}: {e}")


# ─────────────────────────────────────────────
# МАРШРУТЫ
# ─────────────────────────────────────────────

@router.post("/auth/login", response_model=Token)
async def login(
        request: Request,
        response: Response,
        background_tasks: BackgroundTasks,
        db: AsyncSession = Depends(get_db),
        form_data: OAuth2PasswordRequestForm = Depends()
):
    """Аутентификация пользователя"""
    client_ip = request.client.host if request.client else "unknown"
    user_agent = request.headers.get("user-agent", "unknown")

    logger.info(f"Login attempt - email: {form_data.username}, IP: {client_ip}, user-agent: {user_agent}")

    try:
        validate_email_tz(form_data.username)
        validate_password_length(form_data.password)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Проверьте корректность введённых данных и попробуйте ещё раз.",
        )

    # [FIX 2.5] Проверяем блокировку по IP до обращения к БД
    await _check_brute_force(client_ip)

    user = await user_crud.get_by_email(db, form_data.username)
    if user and not user.is_verified:
        logger.warning(
            f"Login blocked - email not confirmed: {form_data.username}, IP: {client_ip}"
        )
        raise HTTPException(status_code=400, detail="email_not_confirmed")

    if not user or not user.has_password or not AuthService.verify_password(form_data.password, user.password_hash):
        # [FIX issue #41] Добавлена проверка user.has_password.
        # Social-only пользователь (password_hash=None) пытается войти
        # через обычную форму email/password — раньше это падало
        # исключением внутри verify_password (passlib не может сравнить
        # с None), а не давало понятный "неверный логин/пароль".
        # Ответ намеренно тот же generic-текст, не раскрывающий что
        # аккаунт social-only — иначе это был бы oracle (см. п. Безопасность
        # в issue "social auth": не раскрывать наличие/тип аккаунта по email).
        logger.warning(f"Failed login attempt - email: {form_data.username}, IP: {client_ip}")
        await _record_failed_attempt(client_ip)
        raise HTTPException(
            status_code=400,
            detail="Проверьте корректность введённых данных и попробуйте ещё раз.",
        )

    await _clear_attempts(client_ip)

    access_token = AuthService.create_access_token({"sub": str(user.id)})
    refresh_token = AuthService.create_refresh_token({"sub": str(user.id)})

    response.set_cookie(
        key="access_token",
        value=access_token,
        httponly=True,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        secure=settings.ENVIRONMENT == "production",
        samesite="lax"
    )
    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60,
        secure=settings.ENVIRONMENT == "production",
        samesite="lax"
    )

    logger.info(f"User {user.id} ({user.email}) successfully logged in from IP: {client_ip}")

    await _handle_login_history_and_notify(
        user, client_ip, user_agent, background_tasks, db
    )

    return Token(access_token=access_token, refresh_token=refresh_token)


@router.post("/auth/register", response_model=dict)
async def register(
        user_data: UserCreate,
        background_tasks: BackgroundTasks,
        db: AsyncSession = Depends(get_db)
):
    """Регистрация нового пользователя"""
    logger.info(f"Registration attempt - email: {user_data.email}, username: {user_data.username}")

    if not user_data.privacy_policy:
        raise HTTPException(status_code=400, detail="Необходимо согласие с Политикой конфиденциальности")

    # [FIX 2.3] Единый ответ при конфликте email/username — HTTP 409.
    # [FIX] Текст подобран так, чтобы совпасть с isRegistrationConflictDetail
    # на фронте (нужны слова "уже существует" + "email"/"username" рядом),
    # но при этом не уточнять, какое именно поле занято — оба случая
    # (email или username) отдают один и тот же текст, чтобы нельзя было
    # перебором узнать, зарегистрирован ли конкретный email.
    existing_user = await user_crud.get_by_email(db, user_data.email)
    if existing_user:
        logger.warning(f"Registration conflict - email: {user_data.email}")
        raise HTTPException(
            status_code=409,
            detail="Пользователь с указанным email или username уже существует",
        )

    existing_username = await user_crud.get_by_username(db, user_data.username)
    if existing_username:
        logger.warning(f"Registration conflict - username: {user_data.username}")
        raise HTTPException(
            status_code=409,
            detail="Пользователь с указанным email или username уже существует",
        )

    if user_data.password != user_data.confirm_password:
        raise HTTPException(status_code=400, detail="Пароли не совпадают")

    new_user = await user_crud.create(db, user_data)
    logger.info(f"User created: {new_user.id} - {new_user.email}")

    await send_confirmation_email(new_user.email, new_user.id, background_tasks, db)

    # [FIX 1.3] НЕ выдаём access_token до подтверждения email.
    # Возвращаем только информационное сообщение.
    return {"detail": "Письмо с подтверждением регистрации отправлено на указанный адрес."}


async def send_confirmation_email(
        email: str,
        user_id,
        background_tasks: BackgroundTasks,
        db: AsyncSession
) -> None:
    """Отправка письма с подтверждением регистрации"""
    token = AuthService.create_verification_token({"sub": str(user_id)})

    verification = EmailVerification(
        user_id=user_id,
        token=token,
        expires_at=datetime.now(timezone.utc) + timedelta(hours=24)
    )
    db.add(verification)
    await db.commit()

    confirmation_link = f"{settings.FRONTEND_URL}/confirm-email?token={token}"
    context = {
        "confirmation_link": confirmation_link,
        "frontend_url": settings.FRONTEND_URL,
        "user_email": email,
        "support_email": settings.SUPPORT_EMAIL,
        "year": datetime.now().year,
        "subject": "Verify your email for PostLink",
    }

    _render_and_send_email(
        to_email=email,
        subject="Verify your email for PostLink",
        template_name="confirm_email",
        context=context,
        background_tasks=background_tasks,
    )


async def send_email(msg: EmailMessage) -> None:
    """Отправка email через SMTP"""
    try:
        use_tls = settings.SMTP_PORT == 465
        async with aiosmtplib.SMTP(
                hostname=settings.SMTP_HOST,
                port=settings.SMTP_PORT,
                use_tls=use_tls,
                # [FIX] aiosmtplib сам поднимает STARTTLS при подключении на
                # портах без implicit TLS (465), если start_tls явно не
                # выключен. Раньше здесь ещё раз вручную звали
                # server.starttls() — вторая попытка падала с
                # "Connection already using TLS", и письмо не уходило вообще.
                start_tls=not use_tls,
                timeout=30
        ) as server:
            await server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            await server.send_message(msg)
            logger.info(f"Email successfully sent to {msg['To']}")
    except Exception as e:
        logger.error(f"Error sending email: {e}")


@router.post("/auth/logout")
async def logout(response: Response):
    """Выход пользователя из системы"""
    response.delete_cookie(key="access_token")
    response.delete_cookie(key="refresh_token")
    logger.info("User logged out")
    return {"detail": "Успешный выход"}


@router.post("/auth/refresh", response_model=Token)
async def refresh_token(
        response: Response,
        refresh_token: str = Cookie(None),
        db: AsyncSession = Depends(get_db)
):
    """Обновление access токена"""
    if not refresh_token:
        raise HTTPException(status_code=400, detail="Refresh токен отсутствует")

    try:
        payload = AuthService.verify_token(refresh_token, "refresh")
        if not payload:
            raise HTTPException(status_code=401, detail="Неверный refresh токен")

        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="Неверный токен")

        user = await user_crud.get_by_id(db, user_id)
        if not user or not user.is_active:
            raise HTTPException(status_code=404, detail="Пользователь не найден")

        new_access_token = AuthService.create_access_token({"sub": str(user.id)})

        response.set_cookie(
            key="access_token",
            value=new_access_token,
            httponly=True,
            max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            secure=settings.ENVIRONMENT == "production",
            samesite="lax"
        )

        logger.info(f"Access token refreshed for user: {user.email}")
        return Token(access_token=new_access_token, token_type="bearer")

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error refreshing token: {str(e)}")
        raise HTTPException(status_code=500, detail="Ошибка сервера")


@router.get("/auth/verify-email")
async def verify_email(
        token: str,
        db: AsyncSession = Depends(get_db)
):
    """Подтверждение email"""
    logger.info(f"Email verification attempt with token: {token[:10]}...")

    result = await db.execute(
        select(EmailVerification).where(
            EmailVerification.token == token,
            EmailVerification.is_used == False
        )
    )
    verification = result.scalar_one_or_none()

    if not verification:
        raise HTTPException(status_code=400, detail="Неверный или истекший токен")

    if verification.expires_at.tzinfo is None:
        verification.expires_at = verification.expires_at.replace(tzinfo=timezone.utc)

    if datetime.now(timezone.utc) > verification.expires_at:
        raise HTTPException(status_code=400, detail="Токен истёк")

    user = await user_crud.get_by_id(db, verification.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="Пользователь не найден")

    if user.is_verified:
        raise HTTPException(status_code=400, detail="Почта уже подтверждена")

    await user_crud.verify_email(db, user)
    verification.is_used = True
    await db.commit()

    logger.info(f"Email verified successfully: {user.email}")
    return {"message": "Почта успешно подтверждена! Теперь вы можете войти в систему."}


@router.post("/auth/resend-confirmation")
async def resend_confirmation(
        body: EmailBody,          # [FIX] email в теле, не query-параметр
        background_tasks: BackgroundTasks,
        db: AsyncSession = Depends(get_db)
):
    """Повторная отправка письма подтверждения"""
    logger.info(f"Resend confirmation requested")

    user = await user_crud.get_by_email(db, body.email)
    if not user:
        # Не раскрываем факт отсутствия email
        return {"detail": "Если email зарегистрирован, письмо отправлено повторно."}

    if user.is_verified:
        raise HTTPException(status_code=400, detail="Email уже подтверждён")

    await send_confirmation_email(user.email, user.id, background_tasks, db)
    return {"detail": "Письмо с подтверждением отправлено повторно"}


@router.post("/auth/password-reset")
async def request_password_reset(
        request: Request,        # [FIX issue #48] нужен для извлечения IP
        body: EmailBody,          # [FIX] email в теле, не query-параметр
        background_tasks: BackgroundTasks,
        db: AsyncSession = Depends(get_db)
):
    """Запрос на сброс пароля"""
    client_ip = request.client.host if request.client else "unknown"
    logger.info(f"Password reset requested - IP: {client_ip}")

    # [FIX issue #48] Проверяем лимит ДО обращения к БД — 5 попыток/сутки
    # на email ИЛИ IP, иначе 429. Раньше лимита не было вообще —
    # можно было слать запросы в цикле неограниченно (спам на почту,
    # нагрузка на SMTP).
    await _check_reset_brute_force(body.email, client_ip)
    await _record_reset_attempt(body.email, client_ip)

    user = await user_crud.get_by_email(db, body.email)

    if user and user.is_verified:
        reset_token = AuthService.create_password_reset_token({"sub": str(user.id)})
        await user_crud.save_password_reset_token(db, user.id, reset_token)

        reset_link = f"{settings.FRONTEND_URL}/auth/password-reset/confirm?token={reset_token}"
        context = {
            "reset_link": reset_link,
            "frontend_url": settings.FRONTEND_URL,
            "support_email": settings.SUPPORT_EMAIL,
            "year": datetime.now().year,
            "subject": "Reset your PostLink password",
        }

        _render_and_send_email(
            to_email=body.email,
            subject="Reset your PostLink password",
            template_name="reset_password",
            context=context,
            background_tasks=background_tasks,
        )
        logger.info(f"Password reset email sent")

    # Всегда одинаковый ответ — не раскрываем наличие email в системе
    return {"detail": "Если вы зарегистрированы, мы отправили вам инструкцию на email"}


@router.post("/auth/password-reset/confirm")
async def confirm_password_reset(
        data: PasswordResetConfirm,   # [FIX 1.4] тело запроса, не query-params
        db: AsyncSession = Depends(get_db)
):
    """Подтверждение сброса пароля"""
    logger.info(f"Password reset confirmation with token: {data.token[:10]}...")

    if data.new_password != data.confirm_password:
        raise HTTPException(status_code=400, detail="Пароли не совпадают")

    payload = AuthService.verify_token(data.token, "reset")
    if not payload:
        raise HTTPException(status_code=400, detail="Недействительный или истекший токен")

    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=400, detail="Неверный токен")

    user = await user_crud.get_by_id(db, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="Пользователь не найден")

    # [FIX 2.2] Инвалидируем токен в БД, чтобы нельзя было использовать повторно
    token_valid = await user_crud.verify_password_reset_token(db, data.token)
    if not token_valid:
        logger.warning(f"Reset token already used or not found in DB")
        raise HTTPException(status_code=400, detail="Токен уже использован или недействителен")

    await user_crud.update_password(db, user, data.new_password)
    logger.info(f"Password reset successfully for user: {user.email}")

    return {"detail": "Пароль успешно обновлён"}


@router.post("/auth/set-password")
async def set_password_for_social_user(
        data: SetPasswordForSocialUser,
        current_user: User = Depends(require_current_user),
        db: AsyncSession = Depends(get_db),
):
    """
    [NEW issue #41] Задать пароль пользователю, у которого его ещё нет
    (social-only — регистрировался только через Яндекс/VK).

    Без current_password в теле запроса — его нет, пользователь никогда
    не задавал пароль. Если у пользователя пароль УЖЕ есть — 409, чтобы
    не обойти обычную проверку current_password из /users/me/password
    через этот отдельный эндпоинт.
    """
    if current_user.has_password:
        raise HTTPException(
            status_code=409,
            detail="Пароль уже установлен. Используйте смену пароля в настройках профиля."
        )

    # [FIX] Схема SetPasswordForSocialUser не содержит поле email —
    # проверка "пароль не содержит email" (правило из ТЗ 8.1) не может
    # выполниться на уровне Pydantic-валидатора без него. Дополняем
    # здесь, зная current_user.email из авторизации.
    from src.schemas.validators import validate_password_no_user_email
    try:
        validate_password_no_user_email(data.new_password, current_user.email)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    await user_crud.set_password(db, current_user, data.new_password)
    logger.info(f"Password set for social-only user: {current_user.email}")

    return {"detail": "Пароль успешно установлен"}
