# app/database.py
from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
import os

# URL подключения к PostgreSQL в Docker контейнере
# Вариант 1: Если FastAPI запущен на хосте (не в Docker)
#DATABASE_URL = "postgresql://postgres:postgres123@localhost:5432/smart_parking"

# Вариант 2: Если FastAPI тоже запущен в Docker (будет позже)
DATABASE_URL = "postgresql://postgres:postgres123@smart-parking-db:5432/smart_parking"

# Создаем engine для подключения к БД
engine = create_engine(
    DATABASE_URL,
    pool_size=10,  # количество подключений в пуле
    max_overflow=20,  # максимальное количество дополнительных подключений
    echo=True  # выводить SQL запросы в консоль (для отладки)
)

# Создаем фабрику сессий
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Базовый класс для моделей
Base = declarative_base()

# Функция для получения сессии БД (зависимость FastAPI)
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()