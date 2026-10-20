# PostLink Frontend

Фронтенд-часть платформы PostLink — блог с live-чатом под каждым постом. Проект реализован на React с TypeScript, использует Vite для быстрой сборки, TailwindCSS для стилей и Redux Toolkit для управления состоянием. Взаимодействие с бэкендом происходит через REST API и WebSocket.

## Основные возможности

- Просмотр ленты постов и отдельных записей с форматированием Markdown.
- Живой чат под каждым постом на WebSocket.
- Регистрация, авторизация и восстановление пароля.
- Личный кабинет: редактирование профиля, смена аватара, управление своими постами.
- Создание и редактирование постов в Markdown-редакторе с загрузкой изображений.

## Технологии

- React 19
- TypeScript
- Vite
- React Router
- TailwindCSS
- Redux Toolkit
- Axios
- Vitest, Playwright (тесты)

## Установка

1. Склонировать репозиторий
2. Перейти в каталог `frontend` и установить зависимости: `npm i`
3. Создать локальный `.env`: `cp .env.example .env` и при необходимости поправить `VITE_BASE_URL` (порты для e2e — см. ниже)
4. Запуск dev-сервера: `npm run dev`
5. Production-сборка: `npm run build`, предпросмотр: `npm run preview`

Развёртывание **бэкенда и БД** для работы с реальным API (отдельный репозиторий, Docker, Postgres) — [docs/backend-local-setup.md](docs/backend-local-setup.md).

## Docker (production и локально для бэкенда)

Статический фронт в **nginx** (multi-stage: Node только на этапе сборки). В финальном образе нет исходников, `node_modules`, тестов и Playwright.

### Порты: что куда

| Сервис | Порт по умолчанию | Где задаётся |
|--------|-------------------|--------------|
| REST API бэкенда (на хосте) | **8000** | `VITE_BASE_URL` в `.env.docker` |
| UI (nginx в Docker) | **8080** на хосте → **80** в контейнере | `FRONTEND_PORT` в `.env.docker` |

Порт UI **8080** — договорённость для Docker, не константа проекта: не конфликтует с API (**8000**), Vite (**5173**) и с **80** (часто занят, в т.ч. nginx в `backend/docker-compose`). Внутри образа nginx всегда на 80; снаружи порт меняется через `FRONTEND_PORT`.

`VITE_BASE_URL` — URL API **с точки зрения браузера на вашей машине**, не hostname контейнера (`backend:8000` в compose для фронта не подходит).

**Вариант по умолчанию** — API слушает на хосте порт **8000** (как в `.env.example`):

```env
# .env.docker
VITE_BASE_URL=http://localhost:8000
FRONTEND_PORT=8080
```

**Отдельный случай: бэкенд из `backend/docker-compose.yml`** — в compose проброшен маппинг `8002:8000`, с хоста API доступен на **8002**. Тогда в `.env.docker` явно:

```env
VITE_BASE_URL=http://localhost:8002
```

После смены `VITE_BASE_URL` нужна пересборка образа (см. ниже).

### Быстрый старт

```bash
cd frontend
cp .env.docker.example .env.docker
# по умолчанию уже VITE_BASE_URL=http://localhost:8000
docker compose --env-file .env.docker up --build
```

UI: `http://localhost:8080`.

### Переменные `VITE_*` и пересборка

Vite вшивает `VITE_*` в бандл **на этапе сборки**. Смена `VITE_BASE_URL` / `VITE_WS_BASE_URL` в `.env.docker` требует пересборки:

```bash
docker compose --env-file .env.docker build --no-cache frontend
docker compose --env-file .env.docker up -d
```

Шаблон для Docker: **`.env.docker.example`**. Файл **`.env`** — для `npm run dev` / e2e (те же правила про порты, но другой файл).

### Профили Compose

| Профиль | Сервис | Назначение |
|---------|--------|------------|
| (по умолчанию) | `frontend` | Production-like: nginx + собранный `dist` |
| `dev` | `frontend-dev` | Vite с HMR, тома на `src/`; нужен локальный `.env` |
| `ci` | `frontend-ci` | Lint + unit: образ только с `node_modules`, код и `tests/unit` с хоста (volume) |

```bash
# Dev-сервер в контейнере (HMR)
docker compose --profile dev up --build frontend-dev

# Lint + unit-тесты
docker compose --profile ci run --rm frontend-ci
```

### Слои, `.dockerignore` и «нет tests в образе»

Это разные вещи:

- **`.dockerignore`** — что не отправлять в **контекст сборки** (меньше контекст, `tests/` исключены).
- **Финальный образ `frontend`** — только nginx + `dist/`; стадии `build`/`production` **не копируют** `tests/` (см. `Dockerfile`), даже если бы они были в контексте.
- **`frontend-ci`** — в образе только зависимости (`target: deps`); `src/` и `tests/unit/` **монтируются** с хоста при `run`, поэтому `tests/` может оставаться в `.dockerignore`.

### Слои и кэш сборки

1. `package.json` + `package-lock.json` → `npm ci` (инвалидируется при смене lockfile).
2. Конфиги и `public/` → отдельные слои до `src/`.
3. `src/` → `tsc` + `vite build` (пересборка при правках кода).

В production-образ попадает только результат `vite build` (`dist/`).

### Только образ без compose

```bash
docker build --target production \
  --build-arg VITE_BASE_URL=http://localhost:8000 \
  -t postlink-frontend:local .

docker run --rm -p 8080:80 postlink-frontend:local
```

UI: `http://localhost:8080` (если порт занят — другой слева, например `-p 8081:80`).

## Переменные окружения

Шаблон — **`.env.example`**. Рабочий файл **`.env`** — только локально, в git не кладём.

| Переменная | Назначение |
|------------|------------|
| `VITE_BASE_URL` | URL REST API для приложения |
| `MOCK_BACKEND_PORT` | Порт mock API при `npm run test:e2e` (если не задан — из `VITE_BASE_URL`, иначе `8000`). В preview-режиме этот URL **вшивается в бандл** при сборке для e2e |
| `VITE_DEV_PORT` | Порт preview/dev для e2e и Playwright `baseURL` (по умолчанию `5173`). Обычный `npm run dev` его не читает — порт 5173, пока не передать `--port` вручную |
| `E2E_WEB_SERVER` | `dev` → `dev-with-mock.cjs` (скрипт `test:e2e:dev`); иначе preview |
| `E2E_SKIP_BUILD` | `1` — не пересобирать `dist/` перед preview (нужен уже собранный бандл с тем же `MOCK_BACKEND_PORT`) |
| `E2E_REUSE_SERVER` | `1` — не поднимать webServer, если preview/mock уже слушают порты (вместе с `E2E_SKIP_BUILD` для быстрого повтора) |
| `VITE_WS_BASE_URL` | WebSocket (опционально) |
| `VITE_USE_CHAT_MOCK` | Чат без реального WS |
| `VITE_DEV_CHAT_POST_ID` | ID поста для страницы `/chat-preview` (опционально; иначе `?postId=` в URL) |

Для e2e с mock: порт API в бандле задаёт **`MOCK_BACKEND_PORT`** (через `getMockBackendUrl()` при `preview-with-mock.cjs`). Для обычного `npm run dev` / ручного `build` — `VITE_BASE_URL`. Если в `.env` порты расходятся, на dev и e2e это нормально; для e2e важен `MOCK_BACKEND_PORT`.

## Архитектура проекта

```
src/
├── app/          # App.tsx, store, layouts, styles
├── pages/
├── widgets/
├── features/
├── entities/
├── shared/
├── hooks/
├── assets/
```

Импорты из `src/` — через alias `@/` (настроен в `tsconfig.json` и `vite.config.ts`).

## Скрипты

`npm run dev` — запуск dev-сервера с горячей перезагрузкой
`npm run build` — сборка production-версии
`npm run preview` — локальный предпросмотр собранного приложения
`npm run lint` — проверка кода ESLint
`npm run test` — запуск unit-тестов (Vitest) в режиме single run
`npm run test:watch` — запуск unit-тестов (Vitest) в watch-режиме
`npm run test:e2e` — e2e (Playwright): production build + preview + mock
`npm run test:e2e:dev` — e2e на Vite dev (HMR, отладка спеков)

## Тестирование и проверки

Три уровня проверок (от быстрых к медленным):

- **Lint (ESLint)**: статический анализ — стиль, типичные ошибки, правила проекта. Не требует браузера и бэкенда.
- **Unit (Vitest)**: бизнес-правила и валидация без браузера. Покрывают auth (email, пароль, username, slice, refresh token), avatar upload, post ownership/sync, global server error, user-settings storage.
- **E2E (Playwright)**: сценарии в браузере; API в тестах чаще перехватывается (`page.route`), при `npm run test:e2e` поднимаются production preview и локальный mock API.

Расположение:

- Unit: `tests/unit/**`
- E2E: `tests/e2e/**`

Перед MR локально обычно достаточно: `npm run lint && npm run test`. E2E — при изменениях в auth, UI, профиле/настройках, постах, protected routes или глобальной обработке ошибок; перед релизом фичи.

### Как запускать локально

1. Установить зависимости: `npm i`
2. Lint: `npm run lint`
3. Unit-тесты:
   - один прогон: `npm run test`
   - watch-режим: `npm run test:watch`
4. E2E: `npm run test:e2e` — Playwright поднимает `scripts/preview-with-mock.cjs` (production build + `vite preview` + mock). Повтор без пересборки: `E2E_SKIP_BUILD=1 E2E_REUSE_SERVER=1 npm run test:e2e` (стек уже запущен). Dev (HMR): `npm run test:e2e:dev`. Перед первым прогоном остановите свой `npm run dev` на порту `VITE_DEV_PORT` — иначе preview не стартует (`--strictPort`).

Порты e2e и `baseURL` берутся из `.env` (`VITE_DEV_PORT`, `MOCK_BACKEND_PORT`); логика — `scripts/e2e-env.cjs`. Для обычной разработки достаточно `VITE_BASE_URL`.

### E2E: что под капотом (кратко)

- `playwright.config.ts` → `webServer`: по умолчанию `node scripts/preview-with-mock.cjs`; `E2E_WEB_SERVER=dev` → `dev-with-mock.cjs`
- `preview-with-mock.cjs`: mock → `npm run build` с `VITE_BASE_URL=<mock origin>` → `vite preview --strictPort`
- Mock: Express в `scripts/mock-backend.cjs` (порт `MOCK_BACKEND_PORT`)
- Часть спеков мокает HTTP в браузере (`page.route`); без мока запросы идут на origin из бандла (порт mock)
- Первый прогон дольше из‑за сборки; `webServer.timeout` — 240 с

### Типичные проблемы при запуске тестов

Если e2e-тесты падают сразу с ошибкой вида **`Executable doesn't exist ...`**, значит Playwright не скачал браузеры. Решение:

- `npx playwright install`

Если Playwright ругается на отсутствующие зависимости ОС (linux) и предлагает `install-deps`, то нужно установить системные пакеты:

- `npx playwright install-deps`

**`Cannot find module 'cors'`** (в логе `[WebServer]`) — не установлены dev-зависимости: `npm i`.

**Порт занят** — задайте в `.env` свободные `MOCK_BACKEND_PORT` и тот же порт в `VITE_BASE_URL`; при конфликте Vite — `VITE_DEV_PORT`.

**Уже запущен свой `npm run dev`** — при `npm run test:e2e` preview **не** переиспользует чужой сервер (по умолчанию). Остановите dev или смените `VITE_DEV_PORT`. Для dev-режима e2e: `npm run test:e2e:dev` (reuse как раньше).

### Как проверки запускаются в CI

Конфигурация — `.gitlab-ci.yml` (jobs `lint` и `unit`, один stage, параллельно). **Pipeline пока отключён** (`workflow: when: never`) — ждём подключения runner.

До включения CI перед MR локально: `npm run lint && npm run test`.

E2E в CI не подключены; их запускают локально (см. рекомендации выше).

### Проверка Vite proxy для social auth

1. Запустите `npm run dev`.
2. Откройте в браузере `http://localhost:5173/auth/social/callback?status=success&code=test` – должна открыться страница `SocialCallbackPage` (не 404).
3. Откройте `http://localhost:5173/auth/oauth/yandex/start` – запрос должен проксироваться на бэкенд (смотрите вкладку Network, URL должен начинаться с `http://localhost:8000/auth/oauth/yandex/start`).
4. Проверьте, что обычные маршруты (например, `/auth/password-reset/confirm`) продолжают работать как SPA.