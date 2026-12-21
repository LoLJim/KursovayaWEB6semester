from app.database import SessionLocal
from app.models import Booking, ParkingSpot, ParkingSpotStatus
from datetime import datetime, timedelta

def expire_old_bookings():
    db = SessionLocal()
    cutoff = datetime.now() - timedelta(minutes=15)
    expired = db.query(Booking).filter(
        Booking.status == "active",
        Booking.start_time <= cutoff,
        Booking.end_time == None
    ).all()
    for b in expired:
        b.status = "expired"
        spot = db.query(ParkingSpot).get(b.spot_id)
        if spot and spot.status == ParkingSpotStatus.booked:
            spot.status = ParkingSpotStatus.free
    db.commit()
    db.close()