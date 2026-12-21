from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import Parking, ParkingSpot, SpotStatus, User
from app.schemas import ParkingResponse, SpotResponse

router = APIRouter(tags=["Парковки и места"])


def count_spots(db: Session, parking_ids: list[int]) -> dict[int, dict[str, int]]:
    """Количество мест по статусам для каждой парковки."""
    counts = {pid: {s.value: 0 for s in SpotStatus} for pid in parking_ids}

    if not parking_ids:
        return counts

    rows = (
        db.query(ParkingSpot.parking_id, ParkingSpot.status, func.count(ParkingSpot.id))
        .filter(ParkingSpot.parking_id.in_(parking_ids))
        .group_by(ParkingSpot.parking_id, ParkingSpot.status)
        .all()
    )

    for parking_id, spot_status, count in rows:
        counts[parking_id][spot_status.value] = count

    return counts


def to_parking_response(parking: Parking, counts: dict[str, int]) -> ParkingResponse:
    response = ParkingResponse.model_validate(parking)
    response.free_spots = counts["free"]
    response.booked_spots = counts["booked"]
    response.occupied_spots = counts["occupied"]
    response.inactive_spots = counts["inactive"]
    response.total_spots = sum(counts.values())
    return response


# ============================================================
# Парковки
# ============================================================

@router.get("/parkings", response_model=list[ParkingResponse])
def list_parkings(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Все действующие парковки — для выбора на карте."""
    parkings = (
        db.query(Parking)
        .filter(Parking.is_active.is_(True))
        .order_by(Parking.name)
        .all()
    )
    counts = count_spots(db, [p.id for p in parkings])
    return [to_parking_response(p, counts[p.id]) for p in parkings]


@router.get("/parkings/{parking_id}", response_model=ParkingResponse)
def get_parking(
    parking_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    parking = db.get(Parking, parking_id)
    if parking is None or not parking.is_active:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Парковка не найдена")

    counts = count_spots(db, [parking.id])
    return to_parking_response(parking, counts[parking.id])


# ============================================================
# Парковочные места
# ============================================================

@router.get("/spots", response_model=list[SpotResponse])
def list_spots(
    parking_id: Optional[int] = None,
    spot_status: Optional[SpotStatus] = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """
    Места для карты.
    ?parking_id=1 — места одной парковки,
    ?spot_status=free — только свободные.
    """
    query = (
        db.query(ParkingSpot)
        .join(Parking)
        .filter(Parking.is_active.is_(True))
    )

    if parking_id is not None:
        query = query.filter(ParkingSpot.parking_id == parking_id)

    if spot_status is not None:
        query = query.filter(ParkingSpot.status == spot_status)

    return query.order_by(ParkingSpot.parking_id, ParkingSpot.spot_number).all()


@router.get("/spots/{spot_id}", response_model=SpotResponse)
def get_spot(
    spot_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    spot = db.get(ParkingSpot, spot_id)
    if spot is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Парковочное место не найдено")
    return spot
