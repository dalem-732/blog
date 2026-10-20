import io

from src.core.minio_client import upload_files_to_minio
from src.core.config import settings
from src.services.image_validator import ImageValidator, MAX_FILE_SIZE


class ImageService:
    def __init__(self, image_validator: ImageValidator):
        self.image_validator = image_validator

    async def upload_images(self, files):
        if not files:
            print("Warning: No files provided for upload.")
            return []

        valid_urls = []
        for file in files:
            content = await file.read()

            if not self.image_validator.is_valid_image(file.filename, file.content_type, content):
                continue

            if len(content) > MAX_FILE_SIZE:
                print(f"File size exceeds limit: {file.filename}")
                continue

            content = self.image_validator.remove_metadata(content)
            file.file = io.BytesIO(content)
            file.file.seek(0)

            try:
                urls = await upload_files_to_minio([file], settings.MINIO_BUCKET_NAME)
                valid_urls.extend(urls)
            except Exception as e:
                print(f"Error uploading images: {e}")

        return valid_urls


image_service = ImageService(ImageValidator())
