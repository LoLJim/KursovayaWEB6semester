from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.database import engine, Base
from app.routers import spots, bookings, admin, guard, owner, city
from app.auth import router as auth_router
from app.routers import ocr  # добавьте импорт

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Smart Parking API", version="1.0.0")

# 👇 ПРАВИЛЬНЫЕ НАСТРОЙКИ CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000",
                   "http://10.232.196.205:3000",
                   "http://10.232.196.205:8000"],  # ТОЧНЫЙ АДРЕС, НЕ ЗВЁЗДОЧКА!
    allow_credentials=True,                   # ОБЯЗАТЕЛЬНО ДЛЯ COOKIE
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router, prefix="/api")
app.include_router(spots.router, prefix="/api")
app.include_router(bookings.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(guard.router, prefix="/api")
app.include_router(owner.router, prefix="/api")
app.include_router(city.router, prefix="/api")

@app.get("/")
def root():
    return {"message": "Smart Parking API is running"}

# ... после других роутеров
app.include_router(ocr.router, prefix="/api")