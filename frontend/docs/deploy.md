# Frontend PostLink — production deploy

Хостовый TLS + Basic Auth для `postlink.frwrd.space` — см. workspace `docs/deploy-postlink.md` и `docs/nginx/postlink-ui.conf` (не в этом репо).

## Состав

- `docker-compose.prod.yml` — один сервис static SPA на `127.0.0.1:8088`
- `docker/nginx.prod.conf` — SPA `try_files`, без Basic Auth и без proxy на backend
- `deploy/scripts/` — build / pull-check (ветка `main`)

Локальный `docker-compose.yml` и `docker/nginx.conf` для dev не менялись по смыслу (в Dockerfile добавлен `ARG NGINX_CONF` с дефолтом `docker/nginx.conf`).

## Первый запуск на VPS

```bash
# под user postlink, в /var/www/postlink/frontend
git clone git@gitlab.pointpulse.ru:l1/postlink/frontend.git .
git checkout main
cp .env.prod.example .env
chmod 600 .env
# при необходимости поправить VITE_*
./deploy/scripts/deploy-build.sh
curl -sf http://127.0.0.1:8088/
```

После смены `VITE_*` нужна пересборка образа (`deploy-build.sh`).

## Cron

```cron
* * * * * /var/www/postlink/frontend/deploy/scripts/deploy-check.sh >> /home/postlink/logs/deploy-frontend.log 2>&1
```

## Откат

```bash
git reset --hard <sha>
./deploy/scripts/deploy-build.sh
```

## Проверки

1. `curl -sf http://127.0.0.1:8088/` — 200 без Basic Auth (loopback)
2. `curl -sf -u user:pass https://postlink.frwrd.space/` — через host nginx с Basic Auth
3. В Network браузера API/WS идут на `apipostlink.frwrd.space`
