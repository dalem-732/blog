#!/bin/bash
# Скрипт ждёт когда PostgreSQL готов принимать соединения

MAX_ATTEMPTS=30
ATTEMPT=0

echo "⏳ Checking if database is ready..."

until python -c "
import asyncio, asyncpg, os, sys
async def check():
    url = os.getenv('DATABASE_URL', '').replace('postgresql+asyncpg://', '')
    try:
        conn = await asyncpg.connect('postgresql://' + url)
        await conn.close()
        return 0
    except Exception as e:
        return 1
sys.exit(asyncio.run(check()))
" 2>/dev/null; do
  ATTEMPT=$((ATTEMPT + 1))
  
  if [ $ATTEMPT -ge $MAX_ATTEMPTS ]; then
    echo "❌ Database connection timeout after $MAX_ATTEMPTS attempts"
    exit 1
  fi
  
  echo "   Database not ready (attempt $ATTEMPT/$MAX_ATTEMPTS), retrying in 2s..."
  sleep 2
done

echo "✅ Database is ready!"
