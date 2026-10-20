from sqlalchemy import Column, String, Boolean, DateTime
from sqlalchemy.dialects.postgresql import ENUM
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from src.core.database import Base
from src.core.minio_client import upload_files_to_minio
from src.core.config import settings
import uuid
import enum


class UserRole(str, enum.Enum):
    user = "user"
    admin = "admin"


class User(Base):
    __tablename__ = "users"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String(255), unique=True, nullable=False, index=True)
    username = Column(String(30), unique=True, nullable=False, index=True)
    # [FIX issue #41] nullable=True — social-only пользователи (Яндекс/VK)
    # создаются без пароля. Использовать has_password (см. ниже) вместо
    # прямой проверки password_hash is not None в бизнес-логике — так
    # намерение читается яснее на месте вызова.
    password_hash = Column(String, nullable=True)
    is_verified = Column(Boolean, default=False)
    avatar_url = Column(String, nullable=True)
    role = Column(ENUM(UserRole, name="userrole", create_type=False), default=UserRole.user, nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    # Relationships
    posts = relationship("Post", back_populates="author", cascade="all, delete-orphan")
    comments = relationship("Comment", back_populates="user", cascade="all, delete-orphan")
    likes = relationship("Like", back_populates="user", cascade="all, delete-orphan")
    # [NEW issue #41] Несколько OAuth-провайдеров на одного пользователя.
    social_identities = relationship(
        "SocialIdentity", back_populates="user", cascade="all, delete-orphan"
    )

    @property
    def is_admin(self):
        return self.role == UserRole.admin

    @property
    def has_password(self) -> bool:
        """
        [NEW issue #41] True, если у пользователя задан обычный пароль.
        Social-only пользователь (только Яндекс/VK, ни разу не вызывал
        set-password) — False. Используется в UserResponse и на фронте,
        чтобы решить, показывать ли форму "текущий пароль" при смене пароля.
        Список привязанных провайдеров в API не отдаём (по контракту issue).
        """
        return self.password_hash is not None

    async def upload_avatar(self, file):
        try:
            # Предполагаем, что upload_files_to_minio возвращает список URL
            urls = await upload_files_to_minio(
                file,
                settings.MINIO_BUCKET_NAME,
                key_prefix=f"avatars/{self.id}",
            )
            # Устанавливаем avatar_url на первый элемент списка или None, если список пуст
            self.avatar_url = urls[0] if urls else None
        except Exception as e:
            print(f"Error uploading avatar: {e}")
            self.avatar_url = None
