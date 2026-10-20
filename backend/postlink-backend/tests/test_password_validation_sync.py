import pytest
from pydantic import ValidationError

from src.schemas.token import PasswordResetConfirm
from src.schemas.user import UserCreate


VALID_PASSWORD = "Test1234!$%Abc"
ALLOWED_SPECIAL_CHARS = ["!", "@", "$", "%", "^", "*", "(", ")", ",", ".", "?", ":", "{", "}", "|"]
FORBIDDEN_CHARS = ["#", "'", '"', "\\", ";", "/", "<", ">", "&"]
OLD_NOW_FORBIDDEN_SPECIAL_CHARS = ["&", "<", ">", '"']


def _assert_has_error(exc: ValidationError, expected: str) -> None:
    errors_text = str(exc).lower()
    assert expected.lower() in errors_text


def _build_user_create(password: str, confirm_password: str | None = None, email: str = "user@example.com") -> UserCreate:
    return UserCreate(
        email=email,
        username="valid_user",
        password=password,
        confirm_password=confirm_password if confirm_password is not None else password,
        privacy_policy=True,
    )


def _build_password_reset_confirm(new_password: str, confirm_password: str | None = None) -> PasswordResetConfirm:
    return PasswordResetConfirm(
        token="test-token",
        new_password=new_password,
        confirm_password=confirm_password if confirm_password is not None else new_password,
    )


class TestUserCreatePasswordValidationSync:
    def test_accepts_valid_password(self):
        schema = _build_user_create(password=VALID_PASSWORD, email="other@example.com")
        assert schema.password == VALID_PASSWORD

    def test_rejects_too_short_password(self):
        with pytest.raises(ValidationError) as exc_info:
            _build_user_create(password="Aa1!bbbbb")
        _assert_has_error(exc_info.value, "at least 12 characters")

    def test_rejects_too_long_password(self):
        with pytest.raises(ValidationError) as exc_info:
            _build_user_create(password=f"{VALID_PASSWORD}{'a' * 90}")
        _assert_has_error(exc_info.value, "at most 100 characters")

    def test_rejects_without_uppercase(self):
        with pytest.raises(ValidationError) as exc_info:
            _build_user_create(password="test1234!$%abc")
        _assert_has_error(exc_info.value, "at least one uppercase letter")

    def test_rejects_without_lowercase(self):
        with pytest.raises(ValidationError) as exc_info:
            _build_user_create(password="TEST1234!$%ABC")
        _assert_has_error(exc_info.value, "at least one lowercase letter")

    def test_rejects_without_digit(self):
        with pytest.raises(ValidationError) as exc_info:
            _build_user_create(password="TestTest!$%Abc")
        _assert_has_error(exc_info.value, "at least one digit")

    def test_rejects_without_special(self):
        with pytest.raises(ValidationError) as exc_info:
            _build_user_create(password="Test1234Abcde")
        _assert_has_error(exc_info.value, "at least one special character")

    @pytest.mark.parametrize("char", ALLOWED_SPECIAL_CHARS)
    def test_accepts_each_allowed_special_char(self, char: str):
        schema = _build_user_create(password=f"Test1234{char}Abc")
        assert schema.password == f"Test1234{char}Abc"

    @pytest.mark.parametrize("char", FORBIDDEN_CHARS)
    def test_rejects_forbidden_chars(self, char: str):
        with pytest.raises(ValidationError) as exc_info:
            _build_user_create(password=f"Test1234!$%{char}Abc")
        _assert_has_error(exc_info.value, "password contains invalid characters")

    def test_hash_is_not_counted_as_allowed_special_if_only_one(self):
        with pytest.raises(ValidationError) as exc_info:
            _build_user_create(password="Test1234#Abcde")
        _assert_has_error(exc_info.value, "at least one special character")

    @pytest.mark.parametrize("char", OLD_NOW_FORBIDDEN_SPECIAL_CHARS)
    def test_old_now_forbidden_special_is_not_counted_if_only_one(self, char: str):
        with pytest.raises(ValidationError) as exc_info:
            _build_user_create(password=f"Test1234{char}Abc")
        _assert_has_error(exc_info.value, "at least one special character")

    def test_rejects_password_containing_email_local_part(self):
        with pytest.raises(ValidationError) as exc_info:
            _build_user_create(password="MySecretuser1!$", email="user@example.com")
        _assert_has_error(exc_info.value, "cannot contain your email")

    def test_rejects_mismatched_confirm_password(self):
        with pytest.raises(ValidationError) as exc_info:
            _build_user_create(password=VALID_PASSWORD, confirm_password="Other1234!$%Xy")
        _assert_has_error(exc_info.value, "passwords do not match")


class TestPasswordResetConfirmValidationSync:
    def test_accepts_valid_password(self):
        schema = _build_password_reset_confirm(new_password=VALID_PASSWORD)
        assert schema.new_password == VALID_PASSWORD

    def test_rejects_too_short_password(self):
        with pytest.raises(ValidationError) as exc_info:
            _build_password_reset_confirm(new_password="Aa1!bbbbb")
        _assert_has_error(exc_info.value, "at least 12 characters")

    def test_rejects_too_long_password(self):
        with pytest.raises(ValidationError) as exc_info:
            _build_password_reset_confirm(new_password=f"{VALID_PASSWORD}{'a' * 90}")
        _assert_has_error(exc_info.value, "at most 100 characters")

    def test_rejects_without_uppercase(self):
        with pytest.raises(ValidationError) as exc_info:
            _build_password_reset_confirm(new_password="test1234!$%abc")
        _assert_has_error(exc_info.value, "at least one uppercase letter")

    def test_rejects_without_lowercase(self):
        with pytest.raises(ValidationError) as exc_info:
            _build_password_reset_confirm(new_password="TEST1234!$%ABC")
        _assert_has_error(exc_info.value, "at least one lowercase letter")

    def test_rejects_without_digit(self):
        with pytest.raises(ValidationError) as exc_info:
            _build_password_reset_confirm(new_password="TestTest!$%Abc")
        _assert_has_error(exc_info.value, "at least one digit")

    def test_rejects_without_special(self):
        with pytest.raises(ValidationError) as exc_info:
            _build_password_reset_confirm(new_password="Test1234Abcde")
        _assert_has_error(exc_info.value, "at least one special character")

    @pytest.mark.parametrize("char", ALLOWED_SPECIAL_CHARS)
    def test_accepts_each_allowed_special_char(self, char: str):
        schema = _build_password_reset_confirm(new_password=f"Test1234{char}Abc")
        assert schema.new_password == f"Test1234{char}Abc"

    @pytest.mark.parametrize("char", FORBIDDEN_CHARS)
    def test_rejects_forbidden_chars(self, char: str):
        with pytest.raises(ValidationError) as exc_info:
            _build_password_reset_confirm(new_password=f"Test1234!$%{char}Abc")
        _assert_has_error(exc_info.value, "password contains invalid characters")

    def test_hash_is_not_counted_as_allowed_special_if_only_one(self):
        with pytest.raises(ValidationError) as exc_info:
            _build_password_reset_confirm(new_password="Test1234#Abcde")
        _assert_has_error(exc_info.value, "at least one special character")

    @pytest.mark.parametrize("char", OLD_NOW_FORBIDDEN_SPECIAL_CHARS)
    def test_old_now_forbidden_special_is_not_counted_if_only_one(self, char: str):
        with pytest.raises(ValidationError) as exc_info:
            _build_password_reset_confirm(new_password=f"Test1234{char}Abc")
        _assert_has_error(exc_info.value, "at least one special character")

    def test_rejects_mismatched_confirm_password(self):
        with pytest.raises(ValidationError) as exc_info:
            _build_password_reset_confirm(new_password=VALID_PASSWORD, confirm_password="Other1234!$%Xy")
        _assert_has_error(exc_info.value, "passwords do not match")
