# Alembic — инструкция для команды

## Что это и зачем

Alembic — система миграций для PostgreSQL. Каждое изменение схемы БД
теперь живёт в git как отдельный файл. Больше никаких "у меня другая БД".

---

## Структура файлов

```
alembic.ini                        ← конфиг Alembic (в корне проекта)
alembic/
  env.py                           ← подключение к БД и импорт моделей
  script.py.mako                   ← шаблон для новых миграций
  versions/
    0001_initial_schema.py         ← начальная схема (все таблицы)
scripts/
  migrate.sh                       ← скрипт запуска миграций в Docker
```

---

## Первый запуск (пересоздание окружения)

```bash
# 1. Удалить старые volumes
docker compose down -v

# 2. Поднять сервисы (БД стартует чистой)
docker compose up -d postgres redis minio

# 3. Применить миграции
docker compose run --rm backend alembic upgrade head

# 4. Запустить бэкенд
docker compose up -d backend
```

Или просто `docker compose up -d` — если в docker-compose.yml прописан
entrypoint с migrate.sh (см. ниже).

---

## Как прописать в docker-compose.yml

Заменить команду запуска бэкенда:

```yaml
backend:
  # ...
  entrypoint: ["/entrypoint.sh"]
  command: >
    bash -c "
      bash /app/scripts/migrate.sh &&
      uvicorn src.main:app --host 0.0.0.0 --port 8000
    "
```

Теперь при каждом `docker compose up` миграции применяются автоматически.

---

## Как добавить новую миграцию

### Вариант 1 — автогенерация (рекомендуется)

Изменили модель в Python → генерируем миграцию автоматически:

```bash
docker compose run --rm backend \
  alembic revision --autogenerate -m "add_saved_posts_table"
```

Alembic сравнит модели с текущей БД и сгенерирует файл в `alembic/versions/`.
**Обязательно проверьте** сгенерированный файл перед коммитом — autogenerate
иногда пропускает специфичные вещи (индексы на выражениях, триггеры).

### Вариант 2 — вручную

```bash
docker compose run --rm backend \
  alembic revision -m "add_saved_posts_table"
```

Откроется пустой шаблон — заполните `upgrade()` и `downgrade()` сами.

---

## Полезные команды

```bash
# Применить все новые миграции
alembic upgrade head

# Откатить последнюю миграцию
alembic downgrade -1

# Откатить до конкретной ревизии
alembic downgrade 0001

# Посмотреть текущее состояние
alembic current

# История миграций
alembic history --verbose

# Сгенерировать SQL без применения (для ревью)
alembic upgrade head --sql
```

---

## Правила для команды

1. **Изменил модель → создай миграцию** в том же PR/коммите.
2. **Никогда не меняй** уже применённую миграцию — создай новую.
3. **Проверяй autogenerate** перед коммитом — иногда генерирует лишнее.
4. **Называй миграции понятно**: `add_saved_posts`, `add_index_to_posts_author`, `rename_column_username`.
5. **Всегда пиши `downgrade()`** — чтобы можно было откатить.

---

## Если что-то пошло не так

### "Target database is not up to date"
```bash
alembic upgrade head
```

### "Can't locate revision"
Кто-то удалил файл миграции из git. Восстанови файл или:
```bash
alembic stamp head  # пометить текущее состояние как актуальное
```

### Хочу начать с чистой БД
```bash
docker compose down -v
docker compose up -d
```
