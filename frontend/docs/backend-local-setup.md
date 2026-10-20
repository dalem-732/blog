# Локальный бэкенд для разработки фронтенда

Краткий справочник для фронтендеров PostLink: как поднять API, БД и зависимости, чтобы работать с реальным бэкендом (не mock).

Репозиторий бэкенда — **отдельный git**: `git@gitlab.pointpulse.ru:l1/postlink/backend.git`

Подробности по архитектуре, API, JWT и моделям — в [readme бэкенда](https://gitlab.pointpulse.ru/l1/postlink/backend/-/blob/main/readme.md).

---

## Что понадобится

| Инструмент | Зачем |
|------------|--------|
| Docker 24+ и Docker Compose 2.20+ | Postgres, Redis, MinIO, FastAPI |
| Клон репозитория **backend** | `docker-compose.yml`, `.env`, код API |
| Node.js 18+ | Фронт (`npm run dev`) |

Python и Poetry на хосте **не обязательны**, если API крутится в Docker.

---

## Какие контейнеры нужны фронтендеру

Для обычной разработки UI достаточно **четырёх сервисов** из `backend/docker-compose.yml`:

| Сервис | Контейнер | Назначение |
|--------|-----------|------------|
| `postgres` | `postlink_postgres` | Пользователи, посты, auth-токены |
| `redis` | `postlink_redis` | Чат под постами (RedisJSON) |
| `minio` | `postlink_minio` | Аватары и картинки в постах |
| `backend` | `postlink_backend` | REST + WebSocket |

**Не нужны** для фронта: `nginx`, блок `postgres-test` / `redis-test` / `minio-test` / `test-runner` (это CI и pytest).

### Порты на хосте (важно для `.env` фронта)

| Сервис | Порт на localhost | Комментарий |
|--------|-------------------|-------------|
| Backend API | **8000** | Проброс `8000:8000` в `docker-compose.yml` |
| PostgreSQL | **5433** | Проброс `5433:5432` |
| Redis | **6382** | |
| RedisInsight | 8001 | UI Redis, опционально |
| MinIO API | 9000 | |
| MinIO Console | 9001 | `minioadmin` / из `.env` |

Swagger: `http://localhost:8000/docs`  
Health: `http://localhost:8000/health`

Если **8000 занят** на вашей машине — поменяйте левую часть проброса в `backend/docker-compose.yml` (например `8002:8000`) и тот же порт укажите в `VITE_BASE_URL` / `MOCK_BACKEND_PORT` во фронте.

---

## Быстрый старт

### 1. Клонировать и настроить бэкенд

```bash
git clone git@gitlab.pointpulse.ru:l1/postlink/backend.git
cd backend
```

Создать `backend/.env` по образцу из раздела [«Быстрый старт»](https://gitlab.pointpulse.ru/l1/postlink/backend/-/blob/main/readme.md) в readme бэкенда. Минимально важно:

```env
POSTGRES_USER=postlink
POSTGRES_PASSWORD=postlink123
POSTGRES_DB=postlink

SECRET_KEY=dev-secret-change-me
JWT_SECRET_KEY=dev-jwt-secret-change-me

# Vite по умолчанию на 5173 — без этого браузер получит CORS
CORS_ORIGINS=["http://localhost:5173"]
```

Полный список переменных и SMTP — в readme бэкенда, раздел «Настройка окружения».

### 2. Запустить инфраструктуру и API

```bash
cd backend

# только нужные сервисы
docker compose up -d postgres redis minio backend

# первый раз — сборка образа backend
docker compose up -d --build postgres redis minio backend
```

Проверка:

```bash
docker ps --filter name=postlink
curl -s http://localhost:8000/health
```

Логи API: `docker compose logs -f backend`

### 3. Инициализировать MinIO (один раз)

Без бакета `postlink` загрузка аватаров и картинок не работает.

**Через веб-консоль:** `http://localhost:9001` → Create bucket `postlink` → Access Policy: public.

**Через MinIO Client (`mc`) с хоста** (логин/пароль — из `backend/.env`, по умолчанию `minioadmin` / `minioadmin`):

```bash
mc alias set postlink http://localhost:9000 minioadmin minioadmin
mc mb postlink/postlink --ignore-existing
mc anonymous set public postlink/postlink
```

Скрипт для docker-сети — `backend/scripts/init-minio.sh` (нужен `mc` внутри контейнера). Подробнее — [readme, «MinIO доступ»](https://gitlab.pointpulse.ru/l1/postlink/backend/-/blob/main/readme.md).

### 4. Подготовить PostgreSQL

Два типовых сценария.

#### A. Пустая схема (регистрация, свои посты)

SQL лежит в этом репозитории: [`docs/sql/postlink-schema.sql`](./sql/postlink-schema.sql)

```bash
# из каталога backend, файл — из клона frontend (или скопируйте к себе)
docker exec -i postlink_postgres psql -U postlink -d postlink \
  < /path/to/frontend/docs/sql/postlink-schema.sql
```

После этого можно зарегистрироваться через UI или `POST /auth/register`.

#### B. Дамп с тестовыми данными (лента, пользователи)

Попросите у коллеги файл `*.sql` (pg_dump) или возьмите из `backend/dumps/` (каталог локальный, в git обычно не коммитится).

```bash
docker exec -i postlink_postgres psql -U postlink -d postlink < postlink_YYYYMMDD.sql
```

Учётные данные БД должны совпадать с `backend/.env` (`postlink` / `postlink123` / база `postlink`).

> **Миграции Alembic:** в readme бэкенда описан `alembic upgrade head`, но каталог миграций может отсутствовать в ветке. Для фронта надёжнее импорт схемы или дампа — см. [«Миграции БД»](https://gitlab.pointpulse.ru/l1/postlink/backend/-/blob/main/readme.md) в backend readme.

### 5. Настроить фронтенд

В корне **frontend**:

```bash
cp .env.example .env
```

```env
VITE_BASE_URL=http://localhost:8000
# VITE_WS_BASE_URL=ws://localhost:8000
```

`VITE_BASE_URL` — URL API **с хоста** (тот же порт, что слева в пробросе `backend` в compose; по умолчанию `8000`). Совпадает со значением в `.env.example`.

Запуск:

```bash
npm i
npm run dev
```

Приложение: `http://localhost:5173`

---

## Схема таблиц (кратко)

Полный DDL — в [`docs/sql/postlink-schema.sql`](./sql/postlink-schema.sql).

| Таблица | Назначение |
|---------|------------|
| `users` | Аккаунты, роли `user` / `admin` |
| `posts` | Посты ленты |
| `comments` | Связь сообщений чата (Redis) с постом |
| `likes` | Лайки |
| `email_verifications` | Подтверждение email |
| `password_resets` | Сброс пароля |
| `push_subscriptions` | Web Push |

Описание полей и связей — [readme бэкенда, «Модели данных»](https://gitlab.pointpulse.ru/l1/postlink/backend/-/blob/main/readme.md).

---

## Связка фронт ↔ бэкенд

| Тема | Где смотреть |
|------|----------------|
| REST base URL | `frontend/src/shared/api/config.ts`, переменная `VITE_BASE_URL` |
| Cookies / JWT | `withCredentials: true`; токен также в `localStorage` |
| Прокси Vite | Только `/auth` → см. `vite.config.ts`; остальное идёт на `VITE_BASE_URL` |
| WebSocket чат | `ws://localhost:8000/posts/{post_id}/chat` (или ваш проброс) — [readme, «WebSocket чат»](https://gitlab.pointpulse.ru/l1/postlink/backend/-/blob/main/readme.md) |
| Эндпоинты auth/posts | [readme, «API Endpoints»](https://gitlab.pointpulse.ru/l1/postlink/backend/-/blob/main/readme.md) |

Для e2e с mock API бэкенд не нужен — см. [README.md](../README.md), раздел про Playwright.

---

## Полезные команды

```bash
# статус контейнеров
docker ps --filter name=postlink

# перезапуск только API
cd backend && docker compose restart backend

# psql внутри контейнера
docker exec -it postlink_postgres psql -U postlink -d postlink

# сколько постов в ленте
docker exec postlink_postgres psql -U postlink -d postlink -c "SELECT COUNT(*) FROM posts;"

# пустая лента для проверки empty state (скрипт бэкенда)
./scripts/dev-posts-feed-empty.sh empty
./scripts/dev-posts-feed-empty.sh restore
```

Создание тестовых пользователей (скрипт бэкенда):  
`postlink-backend/scripts/create_verified_test_users.py` — см. docstring в файле.

---

## Типичные проблемы

| Симптом | Что проверить |
|---------|----------------|
| CORS / запросы блокируются | В `backend/.env` есть `http://localhost:5173` в `CORS_ORIGINS` |
| `Network Error` / connection refused | `VITE_BASE_URL` совпадает с пробросом API в compose, контейнер `postlink_backend` Up |
| 401 на защищённых роутах | Войти через модалку; cookies + Bearer из login |
| Пустая лента без ошибок | Нет постов в БД — регистрация или импорт дампа |
| Картинки/аватар не грузятся | MinIO: бакет `postlink`, скрипт `init-minio.sh` |
| Чат не подключается | Redis Up; при отладке UI можно `VITE_USE_CHAT_MOCK=true` |
| Порт API занят | Сменить проброс в `docker-compose.yml` и обновить `VITE_BASE_URL` |

Общий troubleshooting Postgres/Redis — [readme, «Устранение неполадок»](https://gitlab.pointpulse.ru/l1/postlink/backend/-/blob/main/readme.md).

---

## Ссылки на документацию бэкенда

| Тема | Раздел readme бэкенда |
|------|------------------------|
| Архитектура и стек | [Архитектура](https://gitlab.pointpulse.ru/l1/postlink/backend/-/blob/main/readme.md), [Технологический стек](https://gitlab.pointpulse.ru/l1/postlink/backend/-/blob/main/readme.md) |
| `.env` и docker compose | [Быстрый старт](https://gitlab.pointpulse.ru/l1/postlink/backend/-/blob/main/readme.md) |
| Alembic | [Миграции БД](https://gitlab.pointpulse.ru/l1/postlink/backend/-/blob/main/readme.md) |
| Модели и SQL | [Модели данных](https://gitlab.pointpulse.ru/l1/postlink/backend/-/blob/main/readme.md) |
| Auth / JWT | [Авторизация и JWT](https://gitlab.pointpulse.ru/l1/postlink/backend/-/blob/main/readme.md) |
| REST API | [API Endpoints](https://gitlab.pointpulse.ru/l1/postlink/backend/-/blob/main/readme.md) |
| WebSocket | [WebSocket чат](https://gitlab.pointpulse.ru/l1/postlink/backend/-/blob/main/readme.md) |
| Тесты бэкенда | [Тестирование](https://gitlab.pointpulse.ru/l1/postlink/backend/-/blob/main/readme.md) |

Файлы в репозитории бэкенда, которые часто нужны рядом с compose:

- `docker-compose.yml` — сервисы и порты
- `scripts/init-minio.sh` — бакет S3
- `scripts/dev-posts-feed-empty.sh` — пустая/восстановленная лента
- `postlink-backend/src/models/` — актуальные ORM-модели
