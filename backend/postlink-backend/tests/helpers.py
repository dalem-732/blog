import io


def minimal_jpeg_bytes() -> bytes:
    """Минимальный валидный JPEG для upload-тестов MinIO."""
    from PIL import Image

    buffer = io.BytesIO()
    Image.new("RGB", (1, 1), color="red").save(buffer, format="JPEG")
    return buffer.getvalue()
