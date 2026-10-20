#!/usr/bin/env bash
# Build and (re)start PostLink backend prod stack.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

ENV_FILE="${ENV_FILE:-$ROOT/.env}"
COMPOSE=(docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE")
export COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-postlink-backend}"

if [ ! -f "$ENV_FILE" ]; then
  echo "Missing env file: $ENV_FILE" >&2
  echo "Copy .env.prod.example to .env and fill secrets." >&2
  exit 1
fi

BACKEND_PORT="$(grep -E '^BACKEND_PORT=' "$ENV_FILE" 2>/dev/null | head -1 | cut -d= -f2- || true)"
BACKEND_PORT="${BACKEND_PORT:-8089}"

echo "[deploy-build] project=$COMPOSE_PROJECT_NAME env=$ENV_FILE"
"${COMPOSE[@]}" build
"${COMPOSE[@]}" up -d --remove-orphans

echo "[deploy-build] waiting for health on 127.0.0.1:${BACKEND_PORT}/health ..."
for i in $(seq 1 60); do
  if curl -sf "http://127.0.0.1:${BACKEND_PORT}/health" >/dev/null; then
    echo "[deploy-build] healthy"
    exit 0
  fi
  sleep 2
done

echo "[deploy-build] health check failed" >&2
"${COMPOSE[@]}" ps >&2 || true
exit 1
