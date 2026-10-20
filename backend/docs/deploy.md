# Backend PostLink — production deploy

## Состав

- `docker-compose.prod.yml` — postgres, redis-stack, minio, minio-init, backend (без nginx)
- `postlink-backend/Dockerfile.prod` + `requirements.prod.txt` (без torch/transformers)
- `deploy/scripts/` — entrypoint, build, pull-check

API публикуется на loopback-порту `${BACKEND_PORT:-8089}`. MinIO S3 публикуется только на `127.0.0.1:9000`. Backend ходит в MinIO по Docker DNS `minio:9000` (HTTP). Публичное чтение объектов должно идти через reverse proxy по пути `/{bucket}/...`. `MINIO_SECURE` оставить `false`. `MINIO_PUBLIC_ENDPOINT` задаёт публичный host для URL медиа.

## Первый запуск

```bash
git clone git@gitlab.pointpulse.ru:l1/postlink/backend.git .
git checkout develop
cp .env.prod.example .env
chmod 600 .env
# отредактировать секреты и публичные URL
mkdir -p data
./deploy/scripts/deploy-build.sh
curl -sf "http://127.0.0.1:${BACKEND_PORT:-8089}/health"
```

Локальный `docker-compose.yml` (dev) не использовать на prod.

## Автодеплой по расписанию

```cron
* * * * * /path/to/repo/deploy/scripts/deploy-check.sh >> /path/to/logs/deploy-backend.log 2>&1
```

`deploy-check.sh`: flock → `git fetch origin develop` → при новом SHA `merge --ff-only` → `deploy-build.sh`.

Ветка: `DEPLOY_BRANCH=develop` (по умолчанию).

## Torch / toxicity

В prod-образе нет `torch`/`transformers`. В compose задано `TOXICITY_ENABLED=false`. Локальный `requirements.txt` не менялся.

## Откат

```bash
git reset --hard <sha>
./deploy/scripts/deploy-build.sh
```

## Проверки

1. `curl -sf "http://127.0.0.1:${BACKEND_PORT:-8089}/health"`
2. Через внешний reverse proxy: `curl -sf https://api.example.com/health`
3. Postgres/Redis не слушают `0.0.0.0`. MinIO `:9000` доступен только локально.
4. После загрузки аватара `curl -sfI` на `https://api.example.com/postlink/…` из JSON — 200.
