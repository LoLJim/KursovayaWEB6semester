from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import ParkingSpot, User
from app.schemas import ParkingSpotCreate, ParkingSpotUpdate, ParkingSpotResponse
from app.auth import get_current_admin

router = APIRouter(prefix="/admin", tags=["admin"])

@router.post("/spots", response_model=ParkingSpotResponse)
def create_spot(spot: ParkingSpotCreate, db: Session = Depends(get_db), admin: User = Depends(get_current_admin)):
    new_spot = ParkingSpot(**spot.dict())
    db.add(new_spot)
    db.commit()
    db.refresh(new_spot)
    return new_spot

@router.put("/spots/{spot_id}/status", response_model=ParkingSpotResponse)
def update_spot_status(spot_id: int, update: ParkingSpotUpdate, db: Session = Depends(get_db), admin: User = Depends(get_current_admin)):
    spot = db.query(ParkingSpot).get(spot_id)
    if not spot:
        raise HTTPException(404, "Spot not found")
    if update.status is not None:
        spot.status = update.status
    if update.price_per_hour is not None:
        spot.price_per_hour = update.price_per_hour
    if update.inactive_reason is not None:
        spot.inactive_reason = update.inactive_reason
    db.commit()
    return spot

@router.delete("/spots/{spot_id}")
def delete_spot(spot_id: int, db: Session = Depends(get_db), admin: User = Depends(get_current_admin)):
    spot = db.query(ParkingSpot).get(spot_id)
    if not spot:
        raise HTTPException(404, "Spot not found")
    db.delete(spot)
    db.commit()
    return {"msg": "Deleted"}


