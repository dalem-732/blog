
import pytest
from unittest.mock import patch, AsyncMock, MagicMock
import io

from src.core.minio_client import upload_files_to_minio

pytestmark = pytest.mark.asyncio


def _valid_jpeg_bytes() -> bytes:
    """См. conftest._make_valid_jpeg_bytes — clean_image_metadata требует
    настоящую сигнатуру изображения, произвольные байты не подходят."""
    from PIL import Image
    buf = io.BytesIO()
    Image.new("RGB", (10, 10), color=(50, 120, 200)).save(buf, format="JPEG")
    return buf.getvalue()


class TestMinIO:
    """Тесты для MinIO/S3 интеграции (ТЗ стр.12, 15, 28-29)"""

    async def test_upload_single_file(self, minio_client, mock_upload_file):
        """Тест загрузки одного файла"""
        client, bucket = minio_client

        with patch('src.core.minio_client.session.client') as mock_client:
            mock_s3 = AsyncMock()
            mock_client.return_value.__aenter__.return_value = mock_s3
            mock_s3.list_buckets.return_value = {"Buckets": []}

            urls = await upload_files_to_minio(mock_upload_file, bucket)

            mock_s3.create_bucket.assert_called_once_with(Bucket=bucket)
            assert mock_s3.upload_fileobj.called
            assert isinstance(urls, list)

    async def test_upload_multiple_files(self, minio_client):
        """Тест загрузки нескольких файлов"""
        client, bucket = minio_client

        # Создаем несколько тестовых файлов
        files = []
        for i in range(3):
            content = _valid_jpeg_bytes()
            mock_file = MagicMock()
            mock_file.filename = f"test{i}.jpg"
            mock_file.id = f"file-{i}"
            mock_file.file = io.BytesIO(content)
            files.append(mock_file)

        with patch('src.core.minio_client.session.client') as mock_client:
            mock_s3 = AsyncMock()
            mock_client.return_value.__aenter__.return_value = mock_s3
            mock_s3.list_buckets.return_value = {"Buckets": [{"Name": bucket}]}

            urls = await upload_files_to_minio(files, bucket)

            assert mock_s3.upload_fileobj.call_count == 3
            assert isinstance(urls, list)

    async def test_upload_file_error_handling(self, minio_client, mock_upload_file):
        """Тест обработки ошибок при загрузке"""
        client, bucket = minio_client

        with patch('src.core.minio_client.session.client') as mock_client:
            mock_s3 = AsyncMock()
            mock_client.return_value.__aenter__.return_value = mock_s3
            mock_s3.upload_fileobj.side_effect = Exception("Upload failed")
            mock_s3.list_buckets.return_value = {"Buckets": [{"Name": bucket}]}

            urls = await upload_files_to_minio(mock_upload_file, bucket)

            # Проверяем что вернулся список (может быть пустым или с None)
            assert isinstance(urls, list)

    async def test_upload_invalid_file(self, minio_client):
        """Тест загрузки невалидного файла"""
        client, bucket = minio_client

        # Создаем файл без метода read
        invalid_file = MagicMock()
        invalid_file.file = None
        invalid_file.id = "invalid"
        invalid_file.filename = "test.jpg"

        with patch('src.core.minio_client.session.client') as mock_client:
            mock_s3 = AsyncMock()
            mock_client.return_value.__aenter__.return_value = mock_s3
            mock_s3.list_buckets.return_value = {"Buckets": [{"Name": bucket}]}

            urls = await upload_files_to_minio(invalid_file, bucket)
            assert isinstance(urls, list)

    async def test_upload_to_nonexistent_bucket(self, minio_client, mock_upload_file):
        """Тест загрузки в несуществующий бакет (должен создать)"""
        client, bucket = minio_client

        with patch('src.core.minio_client.session.client') as mock_client:
            mock_s3 = AsyncMock()
            mock_client.return_value.__aenter__.return_value = mock_s3
            mock_s3.list_buckets.return_value = {"Buckets": []}  # бакета нет

            urls = await upload_files_to_minio(mock_upload_file, bucket)

            mock_s3.create_bucket.assert_called_once_with(Bucket=bucket)
            assert mock_s3.upload_fileobj.called
            assert isinstance(urls, list)