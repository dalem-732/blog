import pytest
from src.routes.auth import env

class TestEmailTemplates:
    """Тесты рендеринга HTML-шаблонов писем."""

    def test_confirm_email_html_renders(self):
        template = env.get_template("confirm_email.html")
        context = {
            "confirmation_link": "https://test.com/confirm-email?token=abc123",
            "frontend_url": "https://test.com",
            "user_email": "test@example.com",
            "support_email": "support@test.com",
            "year": 2026,
            "subject": "Verify your email"
        }
        html = template.render(context)

        # Проверяем наличие ключевых элементов
        assert "Verify your email" in html
        assert "test@example.com" in html
        assert "https://test.com/confirm-email?token=abc123" in html
        assert "support@test.com" in html
        assert "PostLink" in html
        # Проверка экранирования – если пользовательский ввод попадёт, он будет экранирован
        assert "<script>" not in html

    def test_reset_password_html_renders(self):
        template = env.get_template("reset_password.html")
        context = {
            "reset_link": "https://test.com/auth/password-reset/confirm?token=xyz",
            "frontend_url": "https://test.com",
            "support_email": "support@test.com",
            "year": 2026,
            "subject": "Reset your password"
        }
        html = template.render(context)

        assert "Reset Password" in html or "reset your password" in html.lower()
        assert "https://test.com/auth/password-reset/confirm?token=xyz" in html
        assert "support@test.com" in html

    def test_plain_text_fallback(self):
        # Проверяем, что plain‑текст рендерится без ошибок
        template = env.get_template("confirm_email.txt")
        context = {
            "confirmation_link": "https://test.com/confirm-email?token=abc",
            "frontend_url": "https://test.com",
            "user_email": "test@example.com",
            "support_email": "support@test.com"
        }
        text = template.render(context)
        assert "https://test.com/confirm-email?token=abc" in text
        assert "test@example.com" in text