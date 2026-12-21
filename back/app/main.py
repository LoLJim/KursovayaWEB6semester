import asyncio
import logging
import os
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.auth import router as auth_router
from app.booking_service import booking_worker
from app.database import get_db
from app.messaging import start_result_consumer
from app.routers import admin, bookings, parkings, recognition, stats, system_admin, violations
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Фоновая обработка броней и приём результатов распознавания
    task = asyncio.create_task(booking_worker())
    start_result_consumer()
    yield
    task.cancel()


app = FastAPI(title="Smart Parking API", version="1.0.0", lifespan=lifespan)

# Frontend ходит через прокси Next.js (тот же адрес), поэтому CORS нужен
# только для прямых обращений к API с другого адреса
cors_origins = os.getenv("CORS_ORIGINS", "http://localhost:3001")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in cors_origins.split(",")],
    allow_credentials=True,  # обязательно для cookie
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router, prefix="/api")
app.include_router(parkings.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(system_admin.router, prefix="/api")
app.include_router(bookings.router, prefix="/api")
app.include_router(violations.router, prefix="/api")
app.include_router(stats.router, prefix="/api")
app.include_router(recognition.router, prefix="/api")


@app.get("/api/health", tags=["Служебные"])
def health(db: Session = Depends(get_db)):
    """Проверка работы API и подключения к БД."""
    db.execute(text("SELECT 1"))
    return {"status": "ok"}
