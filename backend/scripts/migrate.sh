#!/bin/bash
set -e

echo "⏳ Waiting for database..."
# Ждём пока PostgreSQL готов принимать соединения
until python -c "
import asyncio, asyncpg, os, sys
async def check():
    url = os.getenv('DATABASE_URL', '').replace('postgresql+asyncpg://', '')
    try:
        conn = await asyncpg.connect('postgresql://' + url)
        await conn.close()
    except Exception as e:
        sys.exit(1)
asyncio.run(check())
" 2>/dev/null; do
  echo "   DB not ready, retrying in 2s..."
  sleep 2
done

echo "✅ Database is ready"
echo "🔄 Running migrations..."
alembic upgrade head
echo "✅ Migrations applied"
