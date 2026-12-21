from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import ParkingSpot, ParkingSpotStatus, Booking, User
from app.schemas import BookingCreate, BookingResponse
from app.auth import get_current_user
from datetime import datetime, timedelta

router = APIRouter(prefix="/bookings", tags=["bookings"])


@router.post("/", response_model=BookingResponse)
def create_booking(
        booking_data: BookingCreate,
        db: Session = Depends(get_db),
        current_user: User = Depends(get_current_user)
):
    spot = db.query(ParkingSpot).filter(ParkingSpot.id == booking_data.spot_id).first()
    if not spot or spot.status != ParkingSpotStatus.free:
        raise HTTPException(400, "Parking spot not available")

    booking = Booking(
        spot_id=spot.id,
        user_id=current_user.id,
        vehicle_number=booking_data.vehicle_number,
        status="active",
        start_time=datetime.now()
    )
    spot.status = ParkingSpotStatus.booked
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking


@router.post("/{booking_id}/enter")
def enter_booking(booking_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    booking = db.query(Booking).filter(Booking.id == booking_id, Booking.user_id == current_user.id).first()
    if not booking or booking.status != "active":
        raise HTTPException(404, "Active booking not found")
    if booking.start_time + timedelta(minutes=15) < datetime.now():
        booking.status = "expired"
        spot = db.query(ParkingSpot).get(booking.spot_id)
        if spot and spot.status == ParkingSpotStatus.booked:
            spot.status = ParkingSpotStatus.free
        db.commit()
        raise HTTPException(400, "Booking expired")
    spot = db.query(ParkingSpot).get(booking.spot_id)
    if spot:
        spot.status = ParkingSpotStatus.occupied
    db.commit()
    return {"msg": "Entry allowed"}


@router.post("/{booking_id}/exit")
def exit_booking(booking_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    booking = db.query(Booking).filter(Booking.id == booking_id, Booking.user_id == current_user.id).first()
    if not booking:
        raise HTTPException(404, "Booking not found")
    if booking.status == "active":
        booking.status = "completed"
        booking.end_time = datetime.now()
        spot = db.query(ParkingSpot).get(booking.spot_id)
        if spot and spot.status == ParkingSpotStatus.occupied:
            spot.status = ParkingSpotStatus.free
        db.commit()
    return {"msg": "Exit recorded"}