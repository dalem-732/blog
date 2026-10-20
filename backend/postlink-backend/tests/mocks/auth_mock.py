
"""Мок для AuthService, чтобы избежать проблем с bcrypt"""


class MockAuthService:
    """Заменитель AuthService для тестов"""

    @staticmethod
    def verify_password(plain_password: str, hashed_password: str) -> bool:
        # Для тестов просто сравниваем с фиксированным хешем
        return hashed_password == "$2b$12$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW"

    @staticmethod
    def get_password_hash(password: str) -> str:
        # Всегда возвращаем один и тот же хеш для тестов
        return "$2b$12$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW"

    @staticmethod
    def create_access_token(data: dict, expires_delta=None) -> str:
        return "mock_access_token"

    @staticmethod
    def create_refresh_token(data: dict) -> str:
        return "mock_refresh_token"

    @staticmethod
    def verify_token(token: str, token_type: str = "access") -> dict:
        return {"sub": "mock-user-id", "type": token_type}