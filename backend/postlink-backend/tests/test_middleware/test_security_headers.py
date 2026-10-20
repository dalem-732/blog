# tests/test_middleware/test_security_headers.py
"""
issue "Security headers: CSP, X-Frame-Options, X-Content-Type-Options".

X-Content-Type-Options/X-Frame-Options проверяем и на JSON-, и на
HTML-эндпоинте — они должны быть везде одинаково. CSP проверяем отдельно:
строгий на /share/posts/{id} (единственный пользовательский HTML-эндпоинт
бэка), ослабленный на /docs (иначе Swagger UI не грузит ресурсы с CDN),
и отсутствие лишнего CSP-шума на обычных JSON-ответах.
"""
import pytest
from httpx import AsyncClient

from src.models.post import Post

pytestmark = pytest.mark.asyncio


class TestSecurityHeadersGlobal:

    async def test_nosniff_and_frame_options_present_on_json_response(self, client: AsyncClient):
        """Обычный JSON-эндпоинт — базовые заголовки всё равно должны быть."""
        response = await client.get("/posts")

        assert response.headers.get("x-content-type-options") == "nosniff"
        assert response.headers.get("x-frame-options") == "DENY"

    async def test_no_csp_noise_on_plain_json_endpoint(self, client: AsyncClient):
        """
        CSP на чистом JSON браузер не интерпретирует — middleware не должна
        добавлять его туда без необходимости (не HTML-эндпоинт, не /docs).
        """
        response = await client.get("/posts")

        assert "content-security-policy" not in {k.lower() for k in response.headers.keys()}

    async def test_headers_present_on_404(self, client: AsyncClient):
        """Заголовки должны стоять даже на ответах с ошибкой — middleware не должна зависеть от статус-кода."""
        response = await client.get("/posts/00000000-0000-0000-0000-000000000000")

        assert response.headers.get("x-content-type-options") == "nosniff"
        assert response.headers.get("x-frame-options") == "DENY"


class TestSecurityHeadersOgPreview:

    async def test_csp_present_on_og_preview(self, client: AsyncClient, test_post: Post):
        """Единственный пользовательский HTML-эндпоинт бэка — CSP обязателен."""
        response = await client.get(f"/share/posts/{test_post.id}")

        assert response.status_code == 200
        csp = response.headers.get("content-security-policy")
        assert csp is not None
        assert "default-src 'none'" in csp
        assert "frame-ancestors 'none'" in csp

    async def test_og_preview_still_has_base_headers_too(self, client: AsyncClient, test_post: Post):
        response = await client.get(f"/share/posts/{test_post.id}")

        assert response.headers.get("x-content-type-options") == "nosniff"
        assert response.headers.get("x-frame-options") == "DENY"


class TestSecurityHeadersDocs:

    async def test_docs_still_returns_200(self, client: AsyncClient):
        """
        Регрессия: relaxed CSP на /docs не должна ломать саму страницу
        (критерий приёмки issue — Swagger UI должен продолжать работать).
        """
        response = await client.get("/docs")

        assert response.status_code == 200

    async def test_docs_csp_allows_cdn_jsdelivr(self, client: AsyncClient):
        response = await client.get("/docs")

        csp = response.headers.get("content-security-policy")
        assert csp is not None
        assert "cdn.jsdelivr.net" in csp
        # На /docs НЕ должен применяться строгий default-src 'none' с og_preview
        assert "default-src 'none'" not in csp
