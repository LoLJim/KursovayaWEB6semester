from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Booking, ParkingSpot, User
from app.auth import get_current_city

router = APIRouter(prefix="/city", tags=["city"])

@router.get("/stats")
def get_city_stats(db: Session = Depends(get_db), city: User = Depends(get_current_city)):
    total_bookings = db.query(Booking).count()
    active_bookings = db.query(Booking).filter(Booking.status == "active").count()
    total_spots = db.query(ParkingSpot).count()
    occupied_spots = db.query(ParkingSpot).filter(ParkingSpot.status == "occupied").count()
    booked_spots = db.query(ParkingSpot).filter(ParkingSpot.status == "booked").count()
    return {
        "total_bookings": total_bookings,
        "active_bookings": active_bookings,
        "total_spots": total_spots,
        "occupied_spots": occupied_spots,
        "free_spots": total_spots - occupied_spots - booked_spots
    }