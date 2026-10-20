# src/auth/dependencies.py
from fastapi import Cookie, Depends, HTTPException, status, WebSocket
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional
from uuid import UUID

from src.core.database import get_db
from src.models.user import User
from src.auth.jwt import AuthService

security = HTTPBearer(auto_error=False)


async def get_current_user(
        access_token: Optional[str] = Cookie(None),
        credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
        db: AsyncSession = Depends(get_db)
) -> Optional[User]:
    """
    Получить текущего пользователя из токена.

    [issue #54] Cookie first: читаем access JWT из HttpOnly cookie
    access_token (её ставят /auth/login и /auth/refresh). Если cookie
    нет — fallback на Authorization: Bearer, чтобы не уронить
    существующие pytest/Swagger-сценарии, пока FE не выкатил #86.
    Bearer можно будет убрать отдельным тикетом после выката FE.
    """
    # Ленивый импорт внутри функции, чтобы избежать циклического импорта
    from src.crud.user import user_crud

    token = access_token or (credentials.credentials if credentials else None)
    if not token:
        return None

    payload = AuthService.verify_token(token, "access")

    if not payload:
        return None

    user_id = payload.get("sub")
    if not user_id:
        return None

    try:
        user_uuid = UUID(user_id)
    except ValueError:
        return None

    user = await user_crud.get_by_id(db, user_uuid)

    if not user or not user.is_active:
        return None

    return user


async def get_current_user_optional(
        current_user: Optional[User] = Depends(get_current_user)
) -> Optional[User]:
    """Опциональный пользователь (для неавторизованных)"""
    return current_user


async def require_current_user(
        current_user: Optional[User] = Depends(get_current_user)
) -> User:
    """Обязательная авторизация"""
    if not current_user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return current_user


async def require_admin(
        current_user: User = Depends(require_current_user)
) -> User:
    """Только для админов"""
    if not current_user.is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin privileges required"
        )
    return current_user


async def get_current_websocket_user(
        websocket: WebSocket,
        db: AsyncSession
) -> Optional[User]:
    """
    Получить пользователя из WebSocket соединения.

    [issue #54] Cookie first — access_token из HttpOnly cookie (тот же
    паттерн, что и в get_current_user). ?token= в query остаётся
    легаси-fallback'ом: JWT в URL — риск утечки (логи прокси/браузера),
    план — убрать его отдельным тикетом, когда FE полностью перейдёт
    на cookie-only (см. #54, #86).
    """
    # Ленивый импорт внутри функции
    from src.crud.user import user_crud

    token = websocket.cookies.get("access_token") or websocket.query_params.get("token")
    if not token:
        return None

    payload = AuthService.verify_token(token, "access")
    if not payload:
        return None

    user_id = payload.get("sub")
    if not user_id:
        return None

    try:
        user_uuid = UUID(user_id)
    except ValueError:
        return None

    user = await user_crud.get_by_id(db, user_uuid)

    if not user or not user.is_active:
        return None

    return user