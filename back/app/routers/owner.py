from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.database import get_db
from app.models import ParkingSpot, Booking, User
from app.auth import get_current_owner
from datetime import datetime, timedelta

router = APIRouter(prefix="/owner", tags=["owner"])

@router.get("/revenue")
def get_revenue(days: int = 7, db: Session = Depends(get_db), owner: User = Depends(get_current_owner)):
    start_date = datetime.now() - timedelta(days=days)
    results = db.query(
        func.date(Booking.created_at).label("date"),
        func.count(Booking.id).label("bookings")
    ).filter(Booking.status.in_(["completed", "active"]), Booking.created_at >= start_date)\
     .group_by(func.date(Booking.created_at)).order_by("date").all()
    return [{"date": str(r.date), "bookings": r.bookings, "revenue": r.bookings * 100} for r in results]

@router.get("/occupancy")
def get_occupancy(db: Session = Depends(get_db), owner: User = Depends(get_current_owner)):
    total = db.query(ParkingSpot).count()
    occupied = db.query(ParkingSpot).filter(ParkingSpot.status == "occupied").count()
    booked = db.query(ParkingSpot).filter(ParkingSpot.status == "booked").count()
    return {"total": total, "occupied": occupied, "booked": booked, "free": total - occupied - booked}