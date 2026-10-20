import io
import os

import magic
from PIL import Image

ALLOWED_EXTENSIONS = {'jpg', 'jpeg', 'png', 'webp'}
MAX_FILE_SIZE = 5 * 1024 * 1024  # 5 MB


class ImageValidator:
    @staticmethod
    def is_valid_image(filename: str, content_type: str, content: bytes) -> bool:
        try:
            if not ImageValidator.is_allowed_file(filename):
                print(f"File extension not allowed: {filename}")
                return False

            if ImageValidator.has_double_extension(filename):
                print(f"Double extension detected: {filename}")
                return False

            if not ImageValidator.is_valid_mime_type(content_type):
                print(f"Invalid MIME type: {content_type} for file: {filename}")
                return False

            actual_mime_type = magic.from_buffer(content[:1024], mime=True)
            if not ImageValidator.is_mime_type_allowed(actual_mime_type):
                print(f"Actual MIME type does not match allowed types: {actual_mime_type}")
                return False

            img = Image.open(io.BytesIO(content))
            img.verify()
            return True
        except Exception as e:
            print(f"Error validating image: {e}")
            return False

    @staticmethod
    def is_allowed_file(filename):
        extension = os.path.splitext(filename)[1].lower()
        return extension[1:] in ALLOWED_EXTENSIONS

    @staticmethod
    def has_double_extension(filename):
        parts = filename.split('.')
        return len(parts) > 2 and any(part for part in parts[:-1] if part)

    @staticmethod
    def is_valid_mime_type(client_mime_type):
        return client_mime_type in ['image/jpeg', 'image/png', 'image/webp']

    @staticmethod
    def is_mime_type_allowed(mime_type):
        return mime_type in ['image/jpeg', 'image/png', 'image/webp']

    @staticmethod
    def remove_metadata(content: bytes) -> bytes:
        img = Image.open(io.BytesIO(content))
        output = io.BytesIO()
        fmt = img.format or "JPEG"
        save_kwargs = {"format": fmt}
        if fmt == "JPEG":
            save_kwargs["quality"] = 85
        img.save(output, **save_kwargs)
        return output.getvalue()
