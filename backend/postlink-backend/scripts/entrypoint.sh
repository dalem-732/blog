#!/bin/bash
set -e

echo "🚀 Starting PostLink API..."

# Проверяем и генерируем VAPID ключи при запуске
if [ ! -f /app/.vapid_keys ]; then
    echo "🔑 Generating VAPID keys for first time..."
    python /app/scripts/generate_vapid_keys.py
fi

# Загружаем ключи в окружение
if [ -f /app/.vapid_keys ]; then
    export $(cat /app/.vapid_keys | xargs)
    echo "✅ VAPID keys loaded"
fi

# Запускаем приложение
exec "$@"