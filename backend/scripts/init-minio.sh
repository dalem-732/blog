#!/bin/bash

echo "Initializing MinIO bucket..."

# Ждем запуска MinIO
sleep 10

# Создаем bucket для приложения
mc alias set minio http://minio:9000 ${MINIO_ROOT_USER} ${MINIO_ROOT_PASSWORD}
mc mb minio/postlink
mc anonymous set public minio/postlink

echo "MinIO bucket 'postlink' created and set to public"