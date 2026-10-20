import pytest
from pydantic import ValidationError

from src.schemas.token import EmailBody, PasswordResetConfirm
from src.schemas.user import UserCreate
from src.schemas.validators import password_contains_user_email, validate_email_tz, validate_password_no_user_email


VALID_PASSWORD = "Test1234!$%Abc"


def _assert_has_error(exc: ValidationError, expected: str) -> None:
    errors_text = str(exc).lower()
    assert expected.lower() in errors_text


def _build_user_create(
    password: str,
    confirm_password: str | None = None,
    email: str = "user@example.com",
) -> UserCreate:
    return UserCreate(
        email=email,
        username="valid_user",
        password=password,
        confirm_password=confirm_password if confirm_password is not None else password,
        privacy_policy=True,
    )


def _mk_domain(total: int) -> str:
    labels: list[str] = []
    rem = total
    while rem > 0:
        lab = min(63, rem)
        labels.append("a" * lab)
        rem -= lab
        if rem > 0:
            rem -= 1
    return ".".join(labels)


class TestEmailValidationTz:
    def test_accepts_valid_email(self):
        assert validate_email_tz("user@example.com") == "user@example.com"

    def test_trims_surrounding_whitespace(self):
        assert validate_email_tz("  user@example.com  ") == "user@example.com"

    def test_rejects_empty(self):
        with pytest.raises(ValueError, match="Field cannot be empty"):
            validate_email_tz("   ")

    def test_rejects_local_part_longer_than_64(self):
        with pytest.raises(ValueError, match="local part must not exceed 64"):
            validate_email_tz(f"{'a' * 65}@example.com")

    def test_accepts_local_part_64(self):
        assert validate_email_tz(f"{'a' * 64}@example.com") == f"{'a' * 64}@example.com"

    def test_rejects_domain_longer_than_159(self):
        with pytest.raises(ValueError, match="domain must not exceed 159"):
            validate_email_tz(f"u@{_mk_domain(160)}")

    def test_accepts_domain_159(self):
        email = f"u@{_mk_domain(159)}"
        assert validate_email_tz(email) == email

    def test_rejects_total_length_over_254(self):
        with pytest.raises(ValueError, match="must not exceed 254"):
            validate_email_tz(f"{'a' * 250}@b.co")

    @pytest.mark.parametrize("email", [
        "user name@example.com",
        "user--name@example.com",
        "user..name@example.com",
        ".user@example.com",
        "-user@example.com",
        "user@example.com;",
        "user+tag@example.com",
    ])
    def test_rejects_invalid_email_patterns(self, email: str):
        with pytest.raises(ValueError, match="Invalid email format"):
            validate_email_tz(email)

    def test_email_body_uses_tz_validation(self):
        with pytest.raises(ValidationError):
            EmailBody(email=f"u@{_mk_domain(160)}")


class TestPasswordNoUserEmail:
    def test_detects_local_part_in_password(self):
        assert password_contains_user_email("MySecretuser1!$", "user@example.com") is True

    def test_ignores_domain_part_only(self):
        assert password_contains_user_email("Test1234!$%Abc", "user@example.com") is False

    def test_validate_raises_with_english_detail(self):
        with pytest.raises(ValueError, match="Password cannot contain your email"):
            validate_password_no_user_email("MySecretuser1!$", "user@example.com")


class TestPasswordResetConfirmValidationSync:
    def test_rejects_too_long_password(self):
        with pytest.raises(ValidationError) as exc_info:
            PasswordResetConfirm(
                token="test-token",
                new_password=f"{VALID_PASSWORD}{'a' * 90}",
                confirm_password=f"{VALID_PASSWORD}{'a' * 90}",
            )
        _assert_has_error(exc_info.value, "at most 100 characters")

    def test_rejects_too_long_confirm_password(self):
        with pytest.raises(ValidationError) as exc_info:
            PasswordResetConfirm(
                token="test-token",
                new_password=VALID_PASSWORD,
                confirm_password=f"{VALID_PASSWORD}{'a' * 90}",
            )
        _assert_has_error(exc_info.value, "at most 100 characters")
