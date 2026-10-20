#!/usr/bin/env bash
# Wait for Postgres, run Alembic, then exec CMD (uvicorn).
set -euo pipefail

echo "Starting PostLink API (prod)..."

MAX_ATTEMPTS="${DB_WAIT_ATTEMPTS:-30}"
ATTEMPT=0

if [ -z "${DATABASE_URL:-}" ]; then
  DATABASE_URL="postgresql+asyncpg://${POSTGRES_USER:-postgres}:${POSTGRES_PASSWORD:-password}@${POSTGRES_HOST:-postgres}:${POSTGRES_PORT:-5432}/${POSTGRES_DB:-postlink}"
  export DATABASE_URL
fi

echo "Waiting for database..."
until python -c "
import asyncio, asyncpg, os, sys
async def check():
    url = os.environ['DATABASE_URL'].replace('postgresql+asyncpg://', 'postgresql://', 1)
    try:
        conn = await asyncpg.connect(url)
        await conn.close()
        return 0
    except Exception:
        return 1
raise SystemExit(asyncio.run(check()))
" 2>/dev/null; do
  ATTEMPT=$((ATTEMPT + 1))
  if [ "$ATTEMPT" -ge "$MAX_ATTEMPTS" ]; then
    echo "Database connection timeout after ${MAX_ATTEMPTS} attempts"
    exit 1
  fi
  echo "  DB not ready (attempt ${ATTEMPT}/${MAX_ATTEMPTS}), retry in 2s..."
  sleep 2
done
echo "Database is ready"

echo "Running migrations..."
alembic upgrade head
echo "Migrations applied"

echo "Starting: $*"
exec "$@"
