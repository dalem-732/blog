from pydantic import BaseModel, EmailStr, Field, field_validator
from typing import Optional
from uuid import UUID
from datetime import datetime

from src.schemas.validators import validate_email_tz, validate_password_tz


class UserBase(BaseModel):
    email: EmailStr
    username: str = Field(..., min_length=3, max_length=30)

    @field_validator("email")
    @classmethod
    def validate_email_field(cls, v: EmailStr) -> str:
        return validate_email_tz(str(v))

    @field_validator('username')
    @classmethod
    def validate_username(cls, v: str) -> str:
        import re
        if not re.match("^[a-zA-Z0-9_.]+$", v):
            raise ValueError('Username can only contain letters, numbers, _ and .')
        if v.startswith('.') or v.startswith('_') or v.endswith('.') or v.endswith('_'):
            raise ValueError('Username cannot start or end with . or _')
        if '..' in v or '__' in v:
            raise ValueError('Username cannot contain double dots or underscores')
        return v


class UserCreate(UserBase):
    password: str = Field(..., min_length=12, max_length=100)
    confirm_password: str = Field(..., min_length=12, max_length=100)
    privacy_policy: bool = False

    @field_validator('password')
    @classmethod
    def validate_password(cls, v: str, info):
        email = info.data.get('email')
        return validate_password_tz(v, str(email) if email else None)

    @field_validator('confirm_password')
    @classmethod
    def passwords_match(cls, v: str, info):
        if 'password' in info.data and v != info.data['password']:
            raise ValueError('Passwords do not match')
        return v


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=12, max_length=100)

    @field_validator("email")
    @classmethod
    def validate_email_field(cls, v: EmailStr) -> str:
        return validate_email_tz(str(v))


class UserResponse(BaseModel):
    id: UUID
    email: EmailStr
    username: str
    avatar_url: Optional[str] = None
    role: str
    is_verified: bool
    created_at: datetime
    # [NEW issue #41] Признак наличия обычного пароля. Список привязанных
    # OAuth-провайдеров в API намеренно НЕ отдаём (контракт issue) —
    # только этот boolean-флаг, фронт использует его чтобы решить,
    # показывать ли форму "текущий пароль" при смене пароля, или
    # форму "задать пароль" (без current_password) для social-only.
    has_password: bool = True

    model_config = {
        "from_attributes": True
    }


class UserUpdate(BaseModel):
    username: Optional[str] = Field(None, min_length=3, max_length=30)
    avatar_url: Optional[str] = None

    @field_validator('username')
    @classmethod
    def validate_username(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        import re
        if not re.match("^[a-zA-Z0-9_.]+$", v):
            raise ValueError('Username can only contain letters, numbers, _ and .')
        return v



class PasswordChange(BaseModel):
    current_password: str = Field(..., min_length=1, description="Текущий пароль")
    new_password: str = Field(..., min_length=12, max_length=100, description="Новый пароль")
    confirm_password: str = Field(..., min_length=12, max_length=100, description="Подтверждение пароля")

    @field_validator('new_password')
    @classmethod
    def validate_new_password(cls, v: str, info):
        return validate_password_tz(v)

    @field_validator('confirm_password')
    @classmethod
    def passwords_match(cls, v: str, info):
        if 'new_password' in info.data and v != info.data['new_password']:
            raise ValueError('Passwords do not match')
        return v


class SetPasswordForSocialUser(BaseModel):
    """
    [NEW issue #41] Задать пароль для social-only пользователя.

    Без current_password (его нет — пользователь никогда не задавал
    пароль). Валидация нового пароля — те же правила, что при
    регистрации (см. UserCreate.validate_password): длина, обязательные
    символы, запрет содержать email.

    Эндпоинт, который использует эту схему, обязан на уровне роута
    проверить current_user.has_password is False до вызова CRUD —
    иначе пользователь с уже существующим паролем мог бы обойти
    проверку current_password через этот же endpoint.
    """
    new_password: str = Field(..., min_length=12, max_length=100)
    confirm_password: str = Field(..., min_length=12, max_length=100)

    @field_validator('new_password')
    @classmethod
    def validate_new_password(cls, v: str, info):
        return validate_password_tz(v)

    @field_validator('confirm_password')
    @classmethod
    def passwords_match(cls, v: str, info):
        if 'new_password' in info.data and v != info.data['new_password']:
            raise ValueError('Passwords do not match')
        return v


class AccountDeletionRequest(BaseModel):
    current_password: str = Field(..., min_length=1, description="Текущий пароль")
