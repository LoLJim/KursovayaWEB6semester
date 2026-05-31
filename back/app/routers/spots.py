from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import ParkingSpot, ParkingSpotStatus
from app.schemas import ParkingSpotResponse

router = APIRouter(prefix="/spots", tags=["spots"])

@router.get("/", response_model=list[ParkingSpotResponse])
def get_spots(db: Session = Depends(get_db)):
    spots = db.query(ParkingSpot).all()
    return spots

@router.get("/free", response_model=list[ParkingSpotResponse])
def get_free_spots(db: Session = Depends(get_db)):
    spots = db.query(ParkingSpot).filter(ParkingSpot.status == ParkingSpotStatus.free).all()
    return spots

@router.get("/{spot_id}", response_model=ParkingSpotResponse)
def get_spot(spot_id: int, db: Session = Depends(get_db)):
    spot = db.query(ParkingSpot).filter(ParkingSpot.id == spot_id).first()
    if not spot:
        raise HTTPException(404, "Spot not found")
    return spot