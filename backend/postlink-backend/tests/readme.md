🚀 Запуск тестов
Локальный запуск
```
# Запустить все тесты
pytest

# Запустить с подробным выводом
pytest -v

# Запустить конкретный файл
pytest tests/test_models.py -v

# Запустить конкретный тест
pytest tests/test_routes/test_auth_routes.py::TestAuthRoutes::test_register_success -v

# Запустить с покрытием кода
pytest --cov=src --cov-report=html

# Запустить с отладкой (показывать print)
pytest -s

# Запустить с остановкой на первой ошибке
pytest -x
```


Запуск в Docker
```
# Запустить тестовый контейнер
docker-compose run --rm test-runner

# Запустить с пересборкой
docker-compose build --no-cache test-runner
docker-compose run --rm test-runner

# Запустить конкретный тест в Docker
docker-compose run --rm test-runner pytest tests/test_models.py -v
```