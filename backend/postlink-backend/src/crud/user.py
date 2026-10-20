from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional
from uuid import UUID
from datetime import datetime, timedelta

from src.models.user import User, UserRole
from src.schemas.user import UserCreate, UserUpdate
from src.auth.jwt import AuthService
from src.models.passwordreset import PasswordReset


class UserCRUD:
    async def get_by_id(self, db: AsyncSession, user_id: UUID) -> Optional[User]:
        """Получить пользователя по ID"""
        result = await db.execute(
            select(User).where(User.id == user_id)
        )
        return result.scalar_one_or_none()

    async def get_by_email(self, db: AsyncSession, email: str) -> Optional[User]:
        """Получить пользователя по email"""
        result = await db.execute(
            select(User).where(User.email == email.lower())
        )
        return result.scalar_one_or_none()

    async def get_by_username(self, db: AsyncSession, username: str) -> Optional[User]:
        """Получить пользователя по username"""
        result = await db.execute(
            select(User).where(User.username == username)
        )
        return result.scalar_one_or_none()

    async def create(self, db: AsyncSession, user_data: UserCreate) -> User:
        """Создать нового пользователя"""
        hashed_password = AuthService.get_password_hash(user_data.password)

        db_user = User(
            email=user_data.email.lower(),
            username=user_data.username,
            password_hash=hashed_password,
            role=UserRole.user,
            is_active=True,
            is_verified=False
        )

        db.add(db_user)
        await db.commit()
        await db.refresh(db_user)
        return db_user

    async def update(self, db: AsyncSession, user: User, update_data: UserUpdate) -> User:
        """Обновить данные пользователя"""
        update_dict = update_data.model_dump(exclude_unset=True)

        for field, value in update_dict.items():
            setattr(user, field, value)

        await db.commit()
        await db.refresh(user)
        return user

    async def verify_email(self, db: AsyncSession, user: User) -> User:
        """Подтвердить email"""
        user.is_verified = True
        await db.commit()
        await db.refresh(user)
        return user

    async def update_password(self, db: AsyncSession, user: User, new_password: str) -> User:
        """Обновить пароль"""
        user.password_hash = AuthService.get_password_hash(new_password)
        await db.commit()
        await db.refresh(user)
        return user


    async def authenticate(self, db: AsyncSession, email: str, password: str) -> Optional[User]:
        """Аутентификация пользователя"""
        user = await self.get_by_email(db, email)
        if not user:
            return None
        # [FIX issue #41] Social-only пользователь имеет password_hash=None.
        # AuthService.verify_password(plain, None) падает исключением
        # внутри passlib/bcrypt (это не 'wrong password', это неверный
        # тип аргумента) — проверяем has_password ДО вызова verify_password,
        # а не полагаемся на то, что verify_password сам обработает None.
        if not user.has_password:
            return None
        if not AuthService.verify_password(password, user.password_hash):
            return None
        if not user.is_verified:
            return None
        return user

    # ─────────────────────────────────────────────
    # [NEW issue #41] Social auth — create-or-login
    # ─────────────────────────────────────────────

    async def get_by_email_or_none(self, db: AsyncSession, email: str) -> Optional[User]:
        """Алиас get_by_email с более явным именем для читаемости в социальном флоу."""
        return await self.get_by_email(db, email)

    async def create_social_user(
        self,
        db: AsyncSession,
        *,
        email: str,
        username: str,
        avatar_url: Optional[str] = None,
    ) -> User:
        """
        Создать нового пользователя без пароля (social-only).

        is_verified=True сразу — email уже подтверждён провайдером
        (Яндекс/VK), повторное подтверждение через письмо не требуется.
        password_hash=None — пользователь не может войти через
        email/password до вызова set-password.

        avatar_url — внешняя ссылка на аватар из профиля провайдера
        (issue #42, п.3). Загрузка в MinIO не выполняется — сохраняется
        как есть, как обычный внешний URL.

        Уникальность email/username гарантируется на уровне БД
        (unique=True в модели User); вызывающий код (social auth service)
        отвечает за генерацию уникального username по правилам п.4 ДО
        вызова этого метода — здесь нет ретрая при коллизии username.
        """
        db_user = User(
            email=email.lower(),
            username=username,
            password_hash=None,
            role=UserRole.user,
            is_active=True,
            is_verified=True,
            avatar_url=avatar_url,
        )
        db.add(db_user)
        await db.commit()
        await db.refresh(db_user)
        return db_user

    async def delete(self, db: AsyncSession, user: User) -> None:
        """Удалить пользователя из БД (hard delete). Внешние данные (MinIO/Redis)
        должны быть очищены заранее — см. src.services.user_data_cleanup."""
        await db.delete(user)
        await db.commit()

    async def set_password(self, db: AsyncSession, user: User, new_password: str) -> User:
        """
        [NEW issue #41] Задать пароль для social-only пользователя.

        В отличие от update_password (смена уже существующего пароля,
        требует current_password на уровне роута) — этот метод для
        пользователя, у которого пароля ещё не было вообще.
        Проверка has_password/current_password — на уровне роута,
        не здесь: CRUD не должен решать, разрешён ли вызов, только
        выполнять запись.
        """
        user.password_hash = AuthService.get_password_hash(new_password)
        await db.commit()
        await db.refresh(user)
        return user

    async def save_password_reset_token(
        self,
        db: AsyncSession,
        user_id: UUID,
        token: str
    ) -> None:
        """Сохранить токен сброса пароля"""
        reset = PasswordReset(
            user_id=user_id,
            token=token,
            expires_at=datetime.utcnow() + timedelta(minutes=30)
        )
        db.add(reset)
        await db.commit()

    async def verify_password_reset_token(
        self,
        db: AsyncSession,
        token: str
    ) -> Optional[UUID]:
        """Проверить токен сброса пароля"""
        result = await db.execute(
            select(PasswordReset).where(
                PasswordReset.token == token,
                PasswordReset.is_used == False,
                PasswordReset.expires_at > datetime.utcnow()
            )
        )
        reset = result.scalar_one_or_none()
        if reset:
            reset.is_used = True
            await db.commit()
            return reset.user_id
        return None

    async def update_avatar(
        self,
        db: AsyncSession,
        user: User,
        avatar_url: str
    ) -> User:
        """Обновить аватар пользователя"""
        user.avatar_url = avatar_url
        await db.commit()
        await db.refresh(user)
        return user


user_crud = UserCRUD()