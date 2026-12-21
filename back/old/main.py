import os

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db
from app.routers import auth

app = FastAPI(title="Smart Parking API", version="1.0.0")

# Frontend ходит через прокси Next.js (тот же адрес), поэтому CORS нужен
# только для прямых обращений к API, например из Swagger на другом порту
cors_origins = os.getenv("CORS_ORIGINS", "http://localhost:3001")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in cors_origins.split(",")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api")


@app.get("/api/health", tags=["Служебные"])
def health(db: Session = Depends(get_db)):
    """Проверка работы API и подключения к БД."""
    db.execute(text("SELECT 1"))
    return {"status": "ok"}
