import re

_HAS_HTML_TAG = re.compile(r"<[a-z][^>]*>", re.IGNORECASE)
_BR_TAG = re.compile(r"<br\s*/?>", re.IGNORECASE)
_BLOCK_TAG = re.compile(
    r"</?(?:div|p|li|h[1-6]|blockquote|tr)(?:\s[^>]*)?>",
    re.IGNORECASE,
)
_ANY_HTML_TAG = re.compile(r"<[^>]+>")

POST_CONTENT_MIN_LENGTH = 50
POST_CONTENT_MAX_LENGTH = 5000


def contains_html_tags(text: str) -> bool:
    return bool(_HAS_HTML_TAG.search(text))


def strip_html_tags(text: str) -> str:
    if not text or not contains_html_tags(text):
        return text

    without_breaks = _BR_TAG.sub("\n", text)
    without_blocks = _BLOCK_TAG.sub("\n", without_breaks)
    return _ANY_HTML_TAG.sub("", without_blocks)


def sanitize_post_content(content: str) -> str:
    sanitized = strip_html_tags(content)
    if len(sanitized) < POST_CONTENT_MIN_LENGTH:
        raise ValueError("Content must be at least 50 characters long")
    if len(sanitized) > POST_CONTENT_MAX_LENGTH:
        raise ValueError("Content must not exceed 5000 characters")
    return sanitized


def validate_post_title(title: str) -> str:
    """
    ТЗ: символы < и > прямо запрещены в заголовке поста.

    В отличие от content (strip_html_tags — теги молча вырезаются, запрос
    всё равно проходит), для title спецификация требует именно отклонить
    запрос, а не тихо почистить текст — раньше title вообще не проверялся
    и сохранялся с сырыми HTML-тегами (issue "Поведение title и content
    не согласовано").
    """
    if "<" in title or ">" in title:
        raise ValueError("Заголовок не должен содержать символы < и >")
    return title
