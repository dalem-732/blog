from pathlib import Path

import pytest
from jinja2 import Environment, FileSystemLoader, select_autoescape

TEMPLATES_DIR = Path(__file__).resolve().parents[1] / "src" / "templates"

env = Environment(
    loader=FileSystemLoader(TEMPLATES_DIR),
    autoescape=select_autoescape(["html", "xml"]),
)

CONTEXT = {
    "sign_in_time": "2026-07-14 12:34:56 UTC",
    "ip_address": "192.168.1.1",
    "user_agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    "frontend_url": "http://localhost:3000",
    "support_email": "support@postlink.dev",
    "year": 2026,
    "subject": "New sign-in to your PostLink account",
}


class TestNewDeviceEmailTemplate:
    def test_plain_text_renders_required_fields(self):
        text = env.get_template("new_device_signin.txt").render(CONTEXT)

        assert "New sign-in to your PostLink account" in text
        assert "2026-07-14 12:34:56 UTC" in text
        assert "192.168.1.1" in text
        assert "Mozilla/5.0" in text
        assert "support@postlink.dev" in text
        assert "http://localhost:3000" in text
        assert "П" not in text  # no Cyrillic in user-facing copy

    def test_html_renders_required_fields(self):
        html = env.get_template("new_device_signin.html").render(CONTEXT)

        assert "New sign-in to your account" in html
        assert "2026-07-14 12:34:56 UTC" in html
        assert "192.168.1.1" in html
        assert "Mozilla/5.0" in html
        assert "Go to PostLink" in html
        assert "PostLink" in html
        assert "<script>" not in html

    def test_html_template_contains_placeholders(self):
        template_path = TEMPLATES_DIR / "new_device_signin.html"
        content = template_path.read_text(encoding="utf-8")

        for placeholder in ("sign_in_time", "ip_address", "user_agent", "frontend_url", "support_email"):
            assert f"{{{{ {placeholder} }}}}" in content
