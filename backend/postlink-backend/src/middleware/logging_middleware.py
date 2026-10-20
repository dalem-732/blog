import time
import logging
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from typing import Callable
import json

logger = logging.getLogger("postlink.api")


class LoggingMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        # Начало запроса
        start_time = time.time()

        # Получаем информацию о запросе
        client_ip = request.client.host if request.client else "unknown"
        method = request.method
        path = request.url.path
        user_agent = request.headers.get("user-agent", "unknown")

        # Логируем входящий запрос
        logger.info(f"Request started - {method} {path} - IP: {client_ip} - UA: {user_agent}")

        # Для DEBUG режима логируем тело запроса
        if logger.isEnabledFor(logging.DEBUG):
            body = await request.body()
            if body:
                try:
                    # Пытаемся распарсить JSON для красивого вывода
                    json_body = json.loads(body)
                    logger.debug(f"Request body: {json.dumps(json_body, indent=2, ensure_ascii=False)}")
                except:
                    # Если не JSON, логируем как есть (обрезаем длинные)
                    body_str = body.decode()[:500]
                    logger.debug(f"Request body: {body_str}{'...' if len(body) > 500 else ''}")

        # Обрабатываем запрос
        try:
            response = await call_next(request)

            # Время выполнения
            process_time = time.time() - start_time

            # Логируем ответ
            logger.info(
                f"Request completed - {method} {path} - "
                f"Status: {response.status_code} - Time: {process_time:.3f}s"
            )

            # Добавляем заголовок с временем выполнения
            response.headers["X-Process-Time"] = str(process_time)

            return response

        except Exception as e:
            # Логируем ошибки
            process_time = time.time() - start_time
            logger.error(
                f"Request failed - {method} {path} - "
                f"Error: {str(e)} - Time: {process_time:.3f}s",
                exc_info=True
            )
            raise