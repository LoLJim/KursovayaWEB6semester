import os

from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    raise RuntimeError("Не задана переменная окружения DATABASE_URL")

# pool_pre_ping проверяет соединение перед использованием
engine = create_engine(DATABASE_URL, pool_pre_ping=True)

SessionLocal = sessionmaker(bind=engine, autoflush=False)

Base = declarative_base()


def get_db():
    """Сессия БД для одного HTTP-запроса."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
