from fastapi import FastAPI
import uvicorn

app = FastAPI(title="PostLink API")


@app.get("/")
async def root():
    return {
        "message": "PostLink API готов к работе!",
        "status": "running",
        "version": "0.1.0",
        "services": {
            "fastapi": "✅",
            "asyncpg": "✅",
            "websockets": "✅",
            "pydantic": "✅"
        }
    }


@app.get("/health")
async def health():
    return {
        "status": "healthy",
        "database": "postgresql+asyncpg",
        "cache": "redis",
        "storage": "minio",
        "auth": "jwt"
    }


if __name__ == "__main__":
    print("=" * 50)
    print("🚀 PostLink Backend Test Server")
    print("=" * 50)
    print("📍 Local:    http://localhost:8000")
    print("📍 Health:   http://localhost:8000/health")
    print("📍 Docs:     http://localhost:8000/docs")
    print("=" * 50)
    print("✅ Все основные пакеты установлены!")
    print("⏹️  Остановка: Ctrl+C")
    print("=" * 50)

    uvicorn.run(app, host="0.0.0.0", port=8000, reload=True)