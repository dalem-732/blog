📘 PostLink - README.md
markdown
# PostLink Blog Platform

PostLink — это современная блог-платформа с возможностью live-чата под каждым постом. Проект разрабатывается на стеке FastAPI + React с использованием WebSocket для реального времени.

## 📋 Содержание
- Архитектура
- Технологический стек
- Требования
- Быстрый старт
- Структура проекта
- Модели данныз
- Авторизация и JWT
- Конечные точки API
- WebSocket-чат
- Миграции бд
- Тестирование
- Мониторинг
- Команды
- Устранение неполадок
- Road map



### Ключевые особенности:

- **Асинхронность**: Полностью async/await на backend (FastAPI + Async SQLAlchemy)
- **UUID**: Все ID сущностей — UUID v4
- **WebSocket**: Real-time чат с историей в RedisJSON
- **JWT**: Access + Refresh токены в HttpOnly cookies
- **Ролевая модель**: Guest, User, Admin

## 🛠 Технологический стек

### Backend
| Компонент | Технология | Назначение |
|-----------|------------|------------|
| **Framework** | FastAPI | REST API + WebSocket |
| **Database** | PostgreSQL 15 | Реляционные данные |
| **ORM** | SQLAlchemy 2.0 (async) | Модели и миграции |
| **Migrations** | Alembic | Управление схемой БД |
| **Cache/Chat** | Redis 7 + RedisJSON | Хранение сообщений |
| **Storage** | MinIO (S3-compatible) | Аватары, изображения |
| **Auth** | python-jose + passlib | JWT + bcrypt |
| **Validation** | Pydantic v2 | Валидация схем |
| **Container** | Docker + Compose | Контейнеризация |

### Frontend (будет добавлен)
- React + TypeScript
- Vite / Next.js
- TailwindCSS + shadcn/ui
- WebSocket API
- Zustand / Redux Toolkit

## 📦 Требования

- **Docker** 24.0+
- **Docker Compose** 2.20+
- **Python** 3.11+ (локальная разработка)
- **Node.js** 18+ (локальная разработка)
- **Make** (опционально)

## 🚀 Быстрый старт

### Клонирование репозитория
```bash
git clone https://github.com/your-org/postlink.git
cd postlink  
```
### Настройка окружения
Создайте файл .env в корне проекта:

```env
# --- Application ---
ENVIRONMENT=development
DEBUG=true
SECRET_KEY=your-super-secret-key-change-in-production
CORS_ORIGINS=["http://localhost:3000", "http://localhost:5173"]

# --- PostgreSQL ---
POSTGRES_USER=postlink
POSTGRES_PASSWORD=postlink123
POSTGRES_DB=postlink
POSTGRES_HOST=postgres
POSTGRES_PORT=5432

# --- Redis ---
REDIS_URL=redis://redis:6379/0
REDIS_CACHE_TTL=3600

# --- MinIO ---
MINIO_ENDPOINT=minio:9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin123
MINIO_BUCKET_NAME=postlink
MINIO_SECURE=false

# --- JWT ---
JWT_SECRET_KEY=your-jwt-secret-key-change-in-production
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=15
REFRESH_TOKEN_EXPIRE_DAYS=30

# --- Email (для верификации) ---
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-app-password
EMAIL_FROM=noreply@postlink.dev
```
### Запуск через Docker Compose
``` bash
# Сборка и запуск всех сервисов
docker-compose up --build

# Запуск в фоне
docker-compose up -d

# Просмотр логов
docker-compose logs -f backend
```
### Миграции базы данных
``` bash
# Инициализация Alembic
docker-compose exec backend alembic init migrations

# Создание миграции
docker-compose exec backend alembic revision --autogenerate -m "Initial migration"

# Применение миграций
docker-compose exec backend alembic upgrade head
```
### Инициализация MinIO
bash
Создание бакета и политик
docker-compose exec backend sh scripts/init-minio.sh
```
```
### Проверка работоспособности
``` bash
# Health check
curl http://localhost:8000/health

# Документация API
open http://localhost:8000/docs
```
###📁 Структура проекта

```bash
postlink/
├── docker-compose.yml          # Оркестрация сервисов
├── .env                        # Переменные окружения (не в git!)
├── .gitignore                  # Игнорируемые файлы
├── README.md                   # Документация проекта
│
├── postlink-backend/           # Backend сервис
│   ├── Dockerfile              # Контейнер backend
│   ├── pyproject.toml          # Poetry зависимости
│   ├── requirements.txt        # Альтернативные зависимости
│   ├── alembic.ini             # Конфиг миграций
│   │
│   └── src/
│       ├── main.py             # Точка входа
│       │
│       ├── core/               # Ядро приложения
│       │   ├── config.py       # Настройки
│       │   ├── database.py     # Подключение к БД
│       │   └── redis.py        # Redis клиент
│       │
│       ├── models/             # SQLAlchemy модели
│       │   ├── user.py
│       │   ├── post.py
│       │   └── comment.py
│       │
│       ├── schemas/            # Pydantic схемы
│       │   ├── user.py
│       │   └── token.py
│       │
│       ├── auth/               # JWT аутентификация
│       │   ├── jwt.py
│       │   └── dependencies.py
│       │
│       ├── crud/               # CRUD операции
│       │   └── user.py
│       │
│       ├── api/                # API роуты
│       │   ├── auth.py
│       │   ├── users.py
│       │   └── posts.py
│       │
│       └── utils/              # Вспомогательные функции
│
├── postlink-frontend/          # Frontend (будет позже)
│   ├── Dockerfile
│   └── package.json
│
└── scripts/                    # Скрипты
    └── init-minio.sh           # Инициализация MinIO
```

### 💾 Модели данных
``` 
PostgreSQL
Users
sql
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    username VARCHAR(30) UNIQUE NOT NULL,
    password_hash VARCHAR NOT NULL,
    avatar_url VARCHAR,
    role ENUM('user', 'admin') DEFAULT 'user',
    is_active BOOLEAN DEFAULT true,
    is_verified BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
```
``` 
Posts
sql
CREATE TABLE posts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(50) NOT NULL,
    content TEXT NOT NULL,
    preview VARCHAR(300),
    author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    image_urls JSON DEFAULT '[]',
    is_published BOOLEAN DEFAULT true,
    published_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP
);

CREATE INDEX idx_posts_author_id ON posts(author_id);
CREATE INDEX idx_posts_published_at ON posts(published_at DESC);
RedisJSON
```
# Структура чата для поста
``` chat:{post_id} → [
    {
        "id": "uuid",
        "user_id": "uuid",
        "username": "john_doe",
        "avatar": "https://minio/avatars/u1.jpg",
        "message": "Hello!",
        "timestamp": "2024-01-01T12:00:00Z",
        "reactions": {}
    },
    ...
]
```
# 🔐 Авторизация и JWT
Механизм   
Access Token (15 мин) - для доступа к API

Refresh Token (30 дней) - для обновления access token

Verification Token (24 часа) - подтверждение email

Reset Token (30 мин) - сброс пароля

Токены хранятся в HttpOnly cookies
javascript
```// Установка cookie
Set-Cookie: access_token=eyJ...; HttpOnly; Secure; Path=/; Max-Age=900
Set-Cookie: refresh_token=eyJ...; HttpOnly; Secure; Path=/; Max-Age=2592000
```

Flow авторизации
```text
┌────────┐     ┌────────┐     ┌────────┐     ┌────────┐
│ Login  │────▶│ Access │────▶│ Request│────▶│  API   │
│        │     │ Token  │     │ + Token│     │        │
└────────┘     └────────┘     └────────┘     └───┬────┘
                                                  │
                                          ┌───────▼──────┐
                                          │  Verify JWT  │
                                          └───────┬──────┘
                                                  │
                                    ┌─────────────┴─────────────┐
                                    │                           │
                              ┌─────▼─────┐               ┌─────▼─────┐
                              │   Valid   │               │  Expired  │
                              └─────┬─────┘               └─────┬─────┘
                                    │                           │
                                    │                    ┌──────▼──────┐
                                    │                    │   Refresh   │
                                    │                    │    Token    │
                                    │                    └──────┬──────┘
                                    │                           │
                                    └───────────────────────────┘
```
### 🌐 API Endpoints (Эпик 2)
Аутентификация
```
Method	Endpoint	Description	Body	Response
POST	/auth/register	Регистрация	{email, username, password, confirm_password}	{access_token, refresh_token}
POST	/auth/login	Вход	{email, password}	{access_token, refresh_token}
POST	/auth/refresh	Обновление токена	{refresh_token}	{access_token}
POST	/auth/logout	Выход	-	{message}
GET	/auth/verify-email/{token}	Подтверждение email	-	{message}
POST	/auth/password-reset	Запрос сброса	{email}	{message}
POST	/auth/password-reset/confirm	Сброс пароля	{token, new_password, confirm_password}	{message}
```

Пользователи   
```
Method	Endpoint	Description	       Auth	     Response
GET	/users/me	Текущий профиль	        ✅	       User
PUT	/users/me	Обновление профиля	✅	       User
GET	/users/{id}	Получить пользователя	❌	       User
```

### WebSocket

```
Endpoint                              Auth     Описание
WS /posts/{post_id}/chat?token=…      optional Live-чат (гости read-only)
WS /notifications/stream?token=…      required Inbox real-time (issue #52)
```

**Inbox stream** (`/notifications/stream`):
- JWT access в query `token`; без / невалидный / неактивный → close `1008` (не гостевой канал).
- Keepalive: `{ "type": "ping" }` → `{ "type": "pong" }`.
- События: `notification.created` (после create inbox, поля как `NotificationResponse` + `unread_count`); `unread_count.updated` (после mark-all-read / mark-one-read).
- Fan-out in-memory по `user_id` (несколько вкладок). Multi-worker: MVP — один воркер / sticky sessions; Redis pub/sub — follow-up.

# 📊 Валидация (Pydantic)  
### Пароль   
✅ Минимум 12 символов

✅ Хотя бы 1 заглавная буква

✅ Хотя бы 1 строчная буква

✅ Хотя бы 1 цифра

✅ Хотя бы 1 спецсимвол

❌ Запрещены: ' " \ / ; < > # &

❌ Не должен содержать email

### Email   
✅ RFC 5322 формат

✅ Уникальность

✅ До 254 символов

❌ Запрещены двойные точки, пробелы

### Username
✅ 3-30 символов

✅ Латиница, цифры, _, .

❌ Не начинается/заканчивается на _ или .

❌ Нет двойных символов

✅ Уникальность

### Заголовок поста   
✅ 3-50 символов

✅ Кириллица, латиница, цифры, пунктуация

❌ Без эмодзи

❌ Без опасных символов < > &

🧪 Тестирование (Эпик 2)  
bash
```
# Запуск тестов
docker-compose exec backend pytest -v
```

### С покрытием
```
docker-compose exec backend pytest --cov=src --cov-report=html
```

### Конкретный тест
```
docker-compose exec backend pytest tests/test_auth.py -k test_register
```

### Unit тесты (pytest + pytest-asyncio)
python
### tests/test_auth.py
```
async def test_register_user(db_session):
    user_data = {
        "email": "test@example.com",
        "username": "testuser",
        "password": "Test123!@#",
        "confirm_password": "Test123!@#"
    }
    
    response = await client.post("/auth/register", json=user_data)
    assert response.status_code == 201
    assert "access_token" in response.json()
```
### 📈 Мониторинг (Эпик 2)
```
Sentry
python
# src/core/monitoring.py
import sentry_sdk
from src.core.config import settings

sentry_sdk.init(
    dsn=settings.SENTRY_DSN,
    environment=settings.ENVIRONMENT,
    traces_sample_rate=1.0 if settings.DEBUG else 0.2
)
Логирование
python
import logging

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)

logger = logging.getLogger(__name__)
```
### 🐳 Docker Compose сервисы

```yaml
services:
  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"

  redis:
    image: redis/redis-stack:7.2.0-v3  # С поддержкой RedisJSON
    ports:
      - "6379:6379"
      - "8001:8001"  # Redis Insight
    volumes:
      - redis_data:/data

  minio:
    image: minio/minio:latest
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: ${MINIO_ACCESS_KEY}
      MINIO_ROOT_PASSWORD: ${MINIO_SECRET_KEY}
    volumes:
      - minio_data:/data
    ports:
      - "9000:9000"
      - "9001:9001"

  backend:
    build: ./postlink-backend
    depends_on:
      - postgres
      - redis
      - minio
    env_file:
      - .env
    volumes:
      - ./postlink-backend:/app
    ports:
      - "8000:8000"
    command: uvicorn src.main:app --host 0.0.0.0 --port 8000 --reload
```

### 🔧 Команды разработки

#### Backend

```bash
# Установка зависимостей (Poetry)
cd postlink-backend
poetry install

# Запуск локально (без Docker)
poetry run uvicorn src.main:app --reload

# Линтинг
poetry run flake8 src
poetry run black src
poetry run isort src

# Тип-чекер
poetry run mypy src

# Миграции
poetry run alembic upgrade head
poetry run alembic revision --autogenerate -m "message"
```

#### Docker

```bash
# Полная пересборка
docker-compose up --build

# Остановка с удалением томов
docker-compose down -v

# Просмотр логов конкретного сервиса
docker-compose logs -f backend

# Выполнение команды в контейнере
docker-compose exec backend alembic upgrade head
```

### ❗ Устранение неполадок

#### RedisJSON не загружается

```bash
# Используйте redis-stack вместо обычного Redis
docker-compose down
# В docker-compose.yml замените image на redis/redis-stack:latest
docker-compose up -d redis
```

#### Ошибка подключения к PostgreSQL

```bash
# Проверьте, что PostgreSQL готов
docker-compose exec postgres pg_isready -U postlink

# Сброс БД
docker-compose down -v
docker-compose up -d postgres
docker-compose exec backend alembic upgrade head
```

#### JWT Secret Key

```bash
# Генерация безопасного ключа
openssl rand -hex 32
# Добавьте в .env: JWT_SECRET_KEY=сгенерированный_ключ
```

#### MinIO доступ

```bash
# Консоль: http://localhost:9001
# API: http://localhost:9000
# credentials: minioadmin / minioadmin123
```

### 🗺 Roadmap

#### ✅ Эпик 1: Подготовка окружения (Завершен)
- [x] Docker Compose конфигурация
- [x] PostgreSQL, RedisJSON, MinIO
- [x] .env конфигурация
- [x] Poetry зависимости

#### 🚧 Эпик 2: Модели и Авторизация (В работе)
- [x] Модели User, Post (UUID, role ENUM)
- [x] Pydantic схемы с валидацией
- [x] JWT авторизация (access + refresh)
- [x] Асинхронный CRUD для User
- [x] README документация
- [ ] Email верификация
- [ ] Password reset