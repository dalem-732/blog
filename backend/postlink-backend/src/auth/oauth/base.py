# src/auth/oauth/base.py
"""
Базовый интерфейс provider adapter для OAuth-каркаса.

Реальные HTTP-вызовы к API Яндекса и VK — вне скоупа этого issue
(#42, #43). Здесь только контракт: как service слой обращается
к адаптеру, не заботясь о деталях конкретного провайдера.
"""
from abc import ABC, abstractmethod
from typing import Optional

from src.schemas.social_auth import OAuthUserInfo


class OAuthAdapter(ABC):
    """
    Каждый провайдер (Яндекс, VK) реализует этот интерфейс.
    provider_name используется как ключ в OAUTH_ADAPTERS (см. registry.py).
    """

    provider_name: str

    @abstractmethod
    async def build_authorize_url(self, state: str) -> str:
        """
        Вернуть URL, на который редиректить пользователя для начала
        OAuth-флоу (GET /auth/oauth/{provider}/start).
        В mock-адаптере — фиктивный URL, реальный вызов провайдера
        не выполняется (issue #42/#43).

        Асинхронный, а не синхронный: провайдеры с PKCE (VK, issue #43)
        должны СИНХРОННО (относительно вызывающего кода, до возврата URL)
        сохранить code_verifier — например, в Redis по ключу, производному
        от state. Если бы метод был sync и адаптер планировал запись как
        fire-and-forget таск на event loop, возникала бы гонка: пользователь
        может успеть пройти логин на стороне провайдера и вернуться на
        /callback быстрее, чем фоновая запись в Redis завершится, даже
        когда Redis полностью здоров — не просто "риск на случай сбоя".
        """
        raise NotImplementedError

    @abstractmethod
    async def exchange_code_for_user_info(
        self, code: str, state: str, device_id: Optional[str] = None
    ) -> OAuthUserInfo:
        """
        Обменять authorization code на профиль пользователя.
        Реальные адаптеры (Яндекс/VK) делают здесь HTTP-запросы к
        провайдеру. Mock-адаптер возвращает фиктивный OAuthUserInfo без
        сетевых вызовов, чтобы можно было протестировать весь каркас
        create-or-login без живых кредов.

        state — тот же, что был передан в build_authorize_url; нужен
        адаптерам с PKCE (VK) для поиска сохранённого code_verifier.
        Яндекс его не использует.

        device_id — специфика VK ID: провайдер возвращает этот параметр
        в query callback-редиректа, и он обязателен при обмене code на
        токен именно у VK. Опционален и игнорируется остальными
        адаптерами (Яндекс его не отдаёт и не требует).
        """
        raise NotImplementedError
