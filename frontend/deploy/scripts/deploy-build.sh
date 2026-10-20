#!/usr/bin/env bash
# Build and (re)start PostLink frontend prod stack.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

ENV_FILE="${ENV_FILE:-$ROOT/.env}"
COMPOSE=(docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE")
export COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-postlink-frontend}"

if [ ! -f "$ENV_FILE" ]; then
  echo "Missing env file: $ENV_FILE" >&2
  echo "Copy .env.prod.example to .env and fill values." >&2
  exit 1
fi

FRONTEND_PORT="$(grep -E '^FRONTEND_PORT=' "$ENV_FILE" 2>/dev/null | head -1 | cut -d= -f2- || true)"
FRONTEND_PORT="${FRONTEND_PORT:-8088}"

echo "[deploy-build] project=$COMPOSE_PROJECT_NAME env=$ENV_FILE"
"${COMPOSE[@]}" build
"${COMPOSE[@]}" up -d --remove-orphans

echo "[deploy-build] waiting for health on 127.0.0.1:${FRONTEND_PORT}/ ..."
for i in $(seq 1 60); do
  if curl -sf "http://127.0.0.1:${FRONTEND_PORT}/" >/dev/null; then
    echo "[deploy-build] healthy"
    exit 0
  fi
  sleep 2
done

echo "[deploy-build] health check failed" >&2
"${COMPOSE[@]}" ps >&2 || true
exit 1
