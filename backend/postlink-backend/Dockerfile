FROM python:3.11-slim

WORKDIR /app

# Установка системных зависимостей
RUN apt-get update && apt-get install -y \
    gcc \
    g++ \
    libpq-dev \
    libmagic-dev \
    libmagic1 \
    file \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Копирование зависимостей
COPY requirements.txt .
COPY requirements-test.txt .

# Установка зависимостей
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt && \
    pip install --no-cache-dir -r requirements-test.txt

# Копирование исходного кода
COPY . .

# Генерация VAPID ключей при сборке (опционально)
RUN python scripts/generate_vapid_keys.py || echo "VAPID keys will be generated at runtime"

# Создание пользователя
RUN useradd -m -u 1000 appuser && chown -R appuser:appuser /app
USER appuser

# Копирование entrypoint скрипта
COPY --chmod=755 scripts/entrypoint.sh /entrypoint.sh

#ENTRYPOINT ["/entrypoint.sh"]

# Запуск приложения
CMD ["uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]