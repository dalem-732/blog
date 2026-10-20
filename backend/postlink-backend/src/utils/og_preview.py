# src/utils/og_preview.py
"""
Генерация HTML с Open Graph / Twitter Card meta для GET /share/posts/{post_id}.

Краулеры соцсетей (Telegram, Facebook, X, LinkedIn, WhatsApp, Slack, Discord)
не выполняют JS — клиентский SPA не может отдать per-post meta для них.
Этот модуль формирует минимальный серверный HTML специально под них.

Используется Jinja2 с select_autoescape — все переменные экранируются
автоматически при рендере, без риска забыть html.escape() на одном из полей.
Тот же подход уже применяется в проекте для писем (src/routes/auth.py,
src/templates/confirm_email.html) — единый способ рендера HTML на бэке.

Контракт зафиксирован для frontend#109 — менять поля/пути без согласования нельзя.
"""

from __future__ import annotations

from pathlib import Path
from uuid import UUID

from jinja2 import Environment, FileSystemLoader, select_autoescape

_TEMPLATES_DIR = Path(__file__).parent.parent / "templates"

_env = Environment(
    loader=FileSystemLoader(str(_TEMPLATES_DIR)),
    autoescape=select_autoescape(["html"]),
)

_template = _env.get_template("og_post.html")


def build_og_html(
    *,
    post_id: UUID,
    title: str,
    description: str,
    frontend_url: str,
    image_url: str | None = None,
) -> str:
    """
    Собрать HTML-страницу с OG/Twitter meta для одного поста.

    Экранирование всех значений (title, description, url) выполняется
    автоматически движком Jinja2 (autoescape=True) при рендере шаблона —
    пост может содержать произвольный текст, включая кавычки и угловые
    скобки, они безопасно попадут в HTML-атрибуты.

    Параметры:
        post_id: UUID поста — используется для canonical URL.
        title: post.title — идёт в og:title / twitter:title как есть.
        description: post.preview — уже plain text без markdown/HTML
                      (генерируется через generate_preview() в crud/post.py).
        frontend_url: settings.FRONTEND_URL, слеш на конце обрежется сам.
        image_url: первая из post.image_urls, либо None если картинок нет —
                   тогда используется логотип сайта как fallback.

    Возвращает: готовую HTML-строку (text/html).
    """
    frontend_url = frontend_url.rstrip("/")
    canonical_url = f"{frontend_url}/posts/{post_id}"

    has_image = bool(image_url)
    og_image = image_url if has_image else f"{frontend_url}/Logo_Icon.svg"
    twitter_card = "summary_large_image" if has_image else "summary"

    return _template.render(
        title=title,
        description=description or "",
        canonical_url=canonical_url,
        og_image=og_image,
        twitter_card=twitter_card,
    )
