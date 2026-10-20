import logging
from typing import Callable

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware

from src.core.config import settings

logger = logging.getLogger("postlink.security")

# Пути, отдающие настоящий HTML напрямую от бэкенда — только для них
# имеет смысл CSP (для JSON-ответов браузер его не интерпретирует).
# GET /share/posts/{id} — OG-preview для соцсетей-краулеров, единственный
# пользовательский HTML-эндпоинт бэка (issue "Security headers").
_CSP_HTML_PREFIXES = ("/share/posts/",)

# /docs, /redoc, /openapi.json — Swagger UI/ReDoc, включены по умолчанию
# в FastAPI. Swagger UI подгружает JS/CSS с cdn.jsdelivr.net — строгий
# CSP (default-src 'self') сломает страницу, если её не исключить.
_DOCS_PATHS = ("/docs", "/redoc", "/openapi.json")


def _is_html_endpoint(path: str) -> bool:
    return any(path.startswith(prefix) for prefix in _CSP_HTML_PREFIXES)


def _is_docs_endpoint(path: str) -> bool:
    return path in _DOCS_PATHS or path.startswith("/docs") or path.startswith("/redoc")


def _build_csp_for_html_endpoint() -> str:
    """
    CSP для /share/posts/{id}. default-src 'none' — самая строгая база,
    разрешаем только то, что реально нужно og:image/og:url превью.
    frame-ancestors 'none' — современный эквивалент X-Frame-Options,
    но с более гибким контролем (можно перечислить конкретные origin'ы
    соцсетей вместо DENY, если для превью понадобится embed — сейчас
    такого сценария нет, см. issue).
    """
    frontend_origin = settings.FRONTEND_URL.rstrip("/")
    return (
        "default-src 'none'; "
        f"img-src 'self' {frontend_origin} data:; "
        f"connect-src 'self' {frontend_origin}; "
        "frame-ancestors 'none'; "
        "base-uri 'none'"
    )


def _build_relaxed_csp_for_docs() -> str:
    """
    Swagger UI/ReDoc грузят JS/CSS/шрифты с cdn.jsdelivr.net и инлайновые
    <style>/<script> для инициализации. Даём им работать, не оставляя
    страницу вообще без CSP.
    """
    return (
        "default-src 'self'; "
        "script-src 'self' 'unsafe-inline' cdn.jsdelivr.net; "
        "style-src 'self' 'unsafe-inline' cdn.jsdelivr.net; "
        "img-src 'self' data: fastapi.tiangolo.com; "
        "font-src 'self' cdn.jsdelivr.net"
    )


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """
    issue "Security headers: CSP, X-Frame-Options, X-Content-Type-Options".

    X-Content-Type-Options/X-Frame-Options — на все ответы, без исключений
    (JSON-ответы они тоже не портят, а MIME-sniffing/clickjacking защита
    не зависит от типа контента).

    CSP — только на настоящих HTML-эндпоинтах (см. _CSP_HTML_PREFIXES).
    Для чистого JSON CSP браузер не интерпретирует — добавлять его туда
    бессмысленный шум в заголовках, а /docs/redoc сломался бы без
    отдельного, более мягкого набора правил.
    """

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        response = await call_next(request)

        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"

        path = request.url.path
        if _is_html_endpoint(path):
            response.headers["Content-Security-Policy"] = _build_csp_for_html_endpoint()
        elif _is_docs_endpoint(path):
            response.headers["Content-Security-Policy"] = _build_relaxed_csp_for_docs()

        return response
