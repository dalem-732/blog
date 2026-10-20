from pydantic import ValidationError
import pytest

from src.schemas.post import PostCreate
from src.utils.html_sanitize import contains_html_tags, strip_html_tags


def test_strip_html_tags_removes_underline():
    assert strip_html_tags("The <u>agent</u> searches") == "The agent searches"


def test_strip_html_tags_removes_alignment_div():
    assert strip_html_tags('<div style="text-align:center">Centered</div>') == "\nCentered\n"


def test_strip_html_tags_leaves_markdown_unchanged():
    markdown = "**bold** and #tag"
    assert strip_html_tags(markdown) == markdown


def test_contains_html_tags_detects_tags():
    assert contains_html_tags("Hello <u>world</u>") is True
    assert contains_html_tags("**bold** only") is False


def test_sanitize_post_content_rejects_short_text_after_html_strip():
    with pytest.raises(ValidationError):
        PostCreate(title="Valid title", content="<div>" + "a" * 40 + "</div>")


def test_sanitize_post_content_accepts_long_enough_text_after_html_strip():
    post = PostCreate(title="Valid title", content="<u>Hello</u> " + ("content " * 10))
    assert "<u>" not in post.content
    assert "Hello" in post.content
    assert len(post.content) >= 50
