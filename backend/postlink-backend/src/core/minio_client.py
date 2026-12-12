import os
import uuid
import io
import aiofiles
import magic
from PIL import Image
import aioboto3
import asyncio
from botocore.client import Config
import logging
from src.core.config import settings

# Настройка логирования
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Инициализация клиента
session = aioboto3.Session()
minio_client = session


async def ensure_bucket_exists(s3_client, bucket_name):
    """Проверка существования бакета и создание его при отсутствии."""
    try:
        await s3_client.head_bucket(Bucket=bucket_name)
        logger.info(f"Bucket '{bucket_name}' already exists.")
        return
    except Exception:
        pass
    try:
        await s3_client.create_bucket(Bucket=bucket_name)
        logger.info(f"Bucket '{bucket_name}' created.")
    except Exception as e:
        logger.warning(f"Could not create bucket '{bucket_name}': {e}. Assuming it exists.")


async def upload_files_to_minio(files, bucket_name, key_prefix: str = "posts"):
    """Загрузка файлов в MinIO."""
    # Приведение к списку, если передан один файл
    if not isinstance(files, list):
        files = [files]

    urls = []
    async with session.client(
            's3',
            endpoint_url=f'http{"s" if settings.MINIO_SECURE else ""}://{settings.MINIO_ENDPOINT}',
            aws_access_key_id=settings.MINIO_ACCESS_KEY,
            aws_secret_access_key=settings.MINIO_SECRET_KEY,
            config=Config(signature_version='s3v4')
    ) as s3_client:
        # Проверка существования бакета
        await ensure_bucket_exists(s3_client, bucket_name)

        upload_tasks = []
        for file in files:
            stem = file.filename.rsplit('.', 1)[0]
            object_name = f"{key_prefix.rstrip('/')}/{uuid.uuid4()}/{stem}.webp"
            upload_tasks.append(upload_file(s3_client, file, bucket_name, object_name))

        try:
            urls = await asyncio.gather(*upload_tasks)
        except Exception as e:
            logger.error(f"Error uploading files: {e}")

    return urls


async def clean_image_metadata(file_bytes: bytes, content_type: str) -> tuple[bytes, str]:
    """
    Очищает метаданные изображения, пересохраняя его без EXIF и прочих полей.
    Возвращает (очищенные_байты, content_type)
    """
    try:
        # Определяем реальный тип изображения по сигнатуре
        mime = magic.from_buffer(file_bytes, mime=True)
        if mime not in ["image/jpeg", "image/png", "image/webp"]:
            raise ValueError("Unsupported image format")

        # Открываем изображение
        image = Image.open(io.BytesIO(file_bytes))

        # Если изображение в режиме P (палитра) или RGBA -> конвертируем в RGB для JPEG
        output_format = mime.split("/")[-1].upper()  # JPEG, PNG, WEBP
        if output_format == "JPEG" and image.mode in ("RGBA", "P"):
            image = image.convert("RGB")

        # Сохраняем без метаданных
        output = io.BytesIO()
        save_kwargs = {"format": output_format}
        if output_format == "JPEG":
            save_kwargs["quality"] = 85
            save_kwargs["optimize"] = True
            # Удаляем все EXIF
            save_kwargs["exif"] = None
        elif output_format == "PNG":
            save_kwargs["optimize"] = True
        elif output_format == "WEBP":
            save_kwargs["quality"] = 85
            save_kwargs["method"] = 6  # Slowest/best compression

        image.save(output, **save_kwargs)
        cleaned_bytes = output.getvalue()

        # Проверка размера после очистки (может немного вырасти, но обычно уменьшается)
        if len(cleaned_bytes) > 300 * 1024:
            # Если всё ещё больше 300KB – сжимаем сильнее (только для JPEG/WebP)
            if output_format == "JPEG":
                output = io.BytesIO()
                image.save(output, format="JPEG", quality=70, optimize=True, exif=None)
                cleaned_bytes = output.getvalue()
            elif output_format == "WEBP":
                output = io.BytesIO()
                image.save(output, format="WEBP", quality=70, method=6)
                cleaned_bytes = output.getvalue()

        return cleaned_bytes, mime
    except Exception as e:
        # Логируем ошибку и пробрасываем
        raise ValueError(f"Failed to clean image metadata: {str(e)}")


async def upload_file(s3_client, file, bucket_name, object_name):
    """Загрузка одного файла в MinIO с валидацией и очисткой метаданных."""
    valid_formats = ('.jpg', '.jpeg', '.png', '.webp')
    max_file_size = 300 * 1024  # 300 KB

    try:
        if not hasattr(file.file, 'read'):
            logger.error(f"Invalid file object for {object_name}. It must support reading.")
            return None

        if not file.filename.lower().endswith(valid_formats):
            logger.error(f"File '{file.filename}' has an invalid file type. Only JPG, PNG, and WEBP are allowed.")
            return None

        file.file.seek(0)
        original_bytes = file.file.read()
        if len(original_bytes) > max_file_size:
            logger.error(f"File '{file.filename}' exceeds the maximum size of 300 KB.")
            return None

        content_type = getattr(file, 'content_type', None) or ''
        try:
            cleaned_bytes, actual_mime = await clean_image_metadata(
                original_bytes,
                content_type if content_type.startswith('image/') else 'image/jpeg',
            )
            # [FIX issue #39] UploadFile.content_type в Starlette/FastAPI —
            # read-only property, вычисляемое из self.headers.
            # Присвоение `file.content_type = ...` бросает AttributeError:
            # "property 'content_type' of 'UploadFile' object has no setter".
            # actual_mime здесь и так нигде не использовался дальше по коду —
            # изображение уже переконвертировано в WEBP через Image.save() ниже,
            # поэтому просто убираем попытку мутации объекта.
            content_type = actual_mime if content_type.startswith('image/') else content_type
        except ValueError as e:
            logger.error(f"Metadata cleaning failed for {object_name}: {e}")
            return None

        temp_file_path = f"/tmp/{uuid.uuid4()}.webp"
        try:
            with Image.open(io.BytesIO(cleaned_bytes)) as img:
                img.convert("RGB").save(temp_file_path, format='WEBP', quality=80)
        except (IOError, SyntaxError) as e:
            logger.error(f"Image '{file.filename}' is not a valid image: {e}")
            return None

        async with aiofiles.open(temp_file_path, mode='rb') as temp_file:
            await s3_client.upload_fileobj(temp_file, bucket_name, object_name)
        try:
            os.remove(temp_file_path)
        except OSError:
            pass
        file_url = settings.minio_public_object_url(bucket_name, object_name)
        return file_url
    except Exception as e:
        logger.error(f"Error uploading {object_name}: {e}")
        return None


def object_key_from_public_url(url: str, bucket_name: str) -> str | None:
    """Извлечь S3 object key из публичного URL MinIO."""
    if not url:
        return None
    marker = f"/{bucket_name}/"
    idx = url.find(marker)
    if idx != -1:
        return url[idx + len(marker):]
    path = url.split("://", 1)[-1]
    if "/" not in path:
        return None
    return path.split("/", 1)[1] or None


async def delete_objects_by_keys(bucket_name: str, keys: list[str]) -> None:
    """Удалить объекты по точным ключам (батчами до 1000)."""
    unique_keys = [key for key in dict.fromkeys(keys) if key]
    if not unique_keys:
        return

    async with session.client(
            's3',
            endpoint_url=f'http{"s" if settings.MINIO_SECURE else ""}://{settings.MINIO_ENDPOINT}',
            aws_access_key_id=settings.MINIO_ACCESS_KEY,
            aws_secret_access_key=settings.MINIO_SECRET_KEY,
            config=Config(signature_version='s3v4')
    ) as s3_client:
        for offset in range(0, len(unique_keys), 1000):
            chunk = unique_keys[offset:offset + 1000]
            await s3_client.delete_objects(
                Bucket=bucket_name,
                Delete={'Objects': [{'Key': key} for key in chunk]},
            )


async def delete_post_image_objects(bucket_name: str, image_urls: list[str]) -> None:
    """Удалить файлы изображений поста по URL из поля image_urls."""
    keys = [
        key
        for url in image_urls
        if (key := object_key_from_public_url(url, bucket_name))
    ]
    await delete_objects_by_keys(bucket_name, keys)


async def delete_objects_by_prefix(bucket_name: str, key_prefix: str) -> None:
    """Удалить все объекты в бакете с указанным префиксом."""
    prefix = f"{key_prefix.rstrip('/')}/"
    async with session.client(
            's3',
            endpoint_url=f'http{"s" if settings.MINIO_SECURE else ""}://{settings.MINIO_ENDPOINT}',
            aws_access_key_id=settings.MINIO_ACCESS_KEY,
            aws_secret_access_key=settings.MINIO_SECRET_KEY,
            config=Config(signature_version='s3v4')
    ) as s3_client:
        continuation_token = None
        while True:
            list_kwargs = {"Bucket": bucket_name, "Prefix": prefix}
            if continuation_token:
                list_kwargs["ContinuationToken"] = continuation_token

            response = await s3_client.list_objects_v2(**list_kwargs)
            objects = response.get('Contents', [])
            if objects:
                await s3_client.delete_objects(
                    Bucket=bucket_name,
                    Delete={'Objects': [{'Key': obj['Key']} for obj in objects]},
                )

            if not response.get('IsTruncated'):
                break
            continuation_token = response.get('NextContinuationToken')
