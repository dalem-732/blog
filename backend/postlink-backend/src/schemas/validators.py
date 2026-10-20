"""Shared field validators aligned with TZ sections 8.1 (password) and 8.2 (email)."""
import re

from email_validator import EmailNotValidError, validate_email

EMAIL_MAX_TOTAL = 254
EMAIL_MAX_LOCAL = 64
EMAIL_MAX_DOMAIN = 159

EMAIL_ALLOWED_CHARS = re.compile(r"^[a-zA-Z0-9@._-]+$")
EMAIL_FORBIDDEN_CHARS = set("'\";/<>#&")

PASSWORD_MIN_LENGTH = 12
PASSWORD_MAX_LENGTH = 100
_PASSWORD_ALLOWED_SPECIAL = re.compile(r"[!@$%^*(),.?:{}|]")
_PASSWORD_FORBIDDEN = re.compile(r"['\"\\;/<>#&]")


def validate_email_tz(value: str) -> str:
    email = value.strip()
    if not email:
        raise ValueError("Field cannot be empty.")

    if len(email) > EMAIL_MAX_TOTAL:
        raise ValueError("Email must not exceed 254 characters")

    if any(ch.isspace() for ch in email):
        raise ValueError("Invalid email format")

    if "--" in email or ".." in email:
        raise ValueError("Invalid email format")

    if email.startswith(".") or email.startswith("-"):
        raise ValueError("Invalid email format")

    if any(ch in EMAIL_FORBIDDEN_CHARS for ch in email):
        raise ValueError("Invalid email format")

    if not EMAIL_ALLOWED_CHARS.match(email):
        raise ValueError("Invalid email format")

    if email.count("@") != 1:
        raise ValueError("Invalid email format")

    local, domain = email.split("@", 1)
    if not local or not domain:
        raise ValueError("Invalid email format")

    if len(local) > EMAIL_MAX_LOCAL:
        raise ValueError("Email local part must not exceed 64 characters")

    if len(domain) > EMAIL_MAX_DOMAIN:
        raise ValueError("Email domain must not exceed 159 characters")

    try:
        validate_email(email, check_deliverability=False)
    except EmailNotValidError as exc:
        raise ValueError("Invalid email format") from exc

    return email


def validate_password_length(value: str) -> str:
    if len(value) < PASSWORD_MIN_LENGTH:
        raise ValueError("Password must contain at least 12 characters")
    if len(value) > PASSWORD_MAX_LENGTH:
        raise ValueError("Password must contain no more than 100 characters")
    return value


def password_contains_user_email(password: str, email: str) -> bool:
    local_part = email.strip().split("@", 1)[0].lower()
    return bool(local_part and local_part in password.lower())


def validate_password_no_user_email(password: str, email: str) -> str:
    if password_contains_user_email(password, email):
        raise ValueError("Password cannot contain your email")
    return password


def validate_password_tz(value: str, email: str | None = None) -> str:
    validate_password_length(value)

    if not re.search(r"[A-Z]", value):
        raise ValueError("Password must contain at least one uppercase letter")
    if not re.search(r"[a-z]", value):
        raise ValueError("Password must contain at least one lowercase letter")
    if not re.search(r"\d", value):
        raise ValueError("Password must contain at least one digit")
    if not _PASSWORD_ALLOWED_SPECIAL.search(value):
        raise ValueError("Password must contain at least one special character")
    if _PASSWORD_FORBIDDEN.search(value):
        raise ValueError("Password contains invalid characters")

    if email:
        validate_password_no_user_email(value, email)

    return value
