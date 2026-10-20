from pydantic import BaseModel, EmailStr, Field, field_validator
from typing import Optional

from src.schemas.validators import validate_email_tz, validate_password_tz


class Token(BaseModel):
    access_token: str
    refresh_token: Optional[str] = None
    token_type: str = "bearer"


class TokenPayload(BaseModel):
    sub: Optional[str] = None
    exp: Optional[int] = None
    type: Optional[str] = None


class EmailBody(BaseModel):
    email: EmailStr

    @field_validator("email")
    @classmethod
    def validate_email_field(cls, v: EmailStr) -> str:
        return validate_email_tz(str(v))


class PasswordReset(EmailBody):
    pass


class PasswordResetConfirm(BaseModel):
    token: str
    new_password: str = Field(..., min_length=12, max_length=100)
    confirm_password: str = Field(..., min_length=12, max_length=100)

    @field_validator('new_password')
    @classmethod
    def validate_password(cls, v: str) -> str:
        return validate_password_tz(v)

    @field_validator('confirm_password')
    @classmethod
    def passwords_match(cls, v: str, info):
        if 'new_password' in info.data and v != info.data['new_password']:
            raise ValueError('Passwords do not match')
        return v
