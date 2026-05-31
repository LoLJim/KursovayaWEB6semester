from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.database import engine, Base
from app.routers import spots, bookings, admin, guard, owner, city
from app.auth import router as auth_router
from app.utils import expire_old_bookings
import threading
import time

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Smart Parking API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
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

@app.on_event("startup")
def start_background_thread():
    def run_expiry():
        while True:
            time.sleep(60)
            expire_old_bookings()
    thread = threading.Thread(target=run_expiry, daemon=True)
    thread.start()

@app.get("/")
def root():
    return {"message": "Smart Parking API is running"}