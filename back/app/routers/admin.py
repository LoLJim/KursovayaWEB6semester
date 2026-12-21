from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth import require_roles
from app.database import get_db
from app.models import (
    Booking,
    BookingStatus,
    Parking,
    ParkingEmployee,
    ParkingSpot,
    SpotStatus,
    User,
    UserRole,
    Violation,
)
from app.routers.parkings import count_spots, to_parking_response
from app.schemas import ParkingResponse, SpotCreate, SpotResponse, SpotStatusUpdate, SpotUpdate

router = APIRouter(prefix="/admin", tags=["Управление парковкой"])

# Кто может управлять местами
get_manager = require_roles(UserRole.admin, UserRole.owner, UserRole.system_admin)

# Брони, которые ещё действуют или начнутся в будущем
ACTIVE_BOOKING_STATUSES = (
    BookingStatus.pending_payment,
    BookingStatus.confirmed,
    BookingStatus.parked,
)


# ============================================================
# Проверка доступа
# ============================================================

def get_managed_parking_ids(user: User, db: Session) -> Optional[list[int]]:
    """ID парковок пользователя. None — доступ ко всем."""
    if user.role == UserRole.system_admin:
        return None

    if user.role == UserRole.owner:
        rows = db.query(Parking.id).filter(Parking.owner_id == user.id).all()
        return [row.id for row in rows]

    # Администратор — парковка из назначения
    rows = (
        db.query(ParkingEmployee.parking_id)
        .filter(ParkingEmployee.user_id == user.id)
        .all()
    )
    return [row.parking_id for row in rows]


def check_parking_access(user: User, parking_id: int, db: Session) -> None:
    allowed = get_managed_parking_ids(user, db)
    if allowed is not None and parking_id not in allowed:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Нет доступа к этой парковке")


def get_spot_for_manager(spot_id: int, user: User, db: Session) -> ParkingSpot:
    spot = db.get(ParkingSpot, spot_id)
    if spot is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Парковочное место не найдено")
    check_parking_access(user, spot.parking_id, db)
    return spot


def has_active_bookings(spot_id: int, db: Session) -> bool:
    """Есть ли текущие или будущие брони на место."""
    now = datetime.now(timezone.utc)
    return (
        db.query(Booking.id)
        .filter(
            Booking.spot_id == spot_id,
            Booking.status.in_(ACTIVE_BOOKING_STATUSES),
            Booking.end_time > now,
        )
        .first()
        is not None
    )


def commit_or_conflict(db: Session) -> None:
    """Сохранение с понятной ошибкой при повторяющемся номере места."""
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Место с таким номером уже есть на этой парковке",
        )


# ============================================================
# Парковки сотрудника
# ============================================================

@router.get("/parkings", response_model=list[ParkingResponse])
def my_parkings(
    db: Session = Depends(get_db),
    user: User = Depends(get_manager),
):
    """Парковки, которыми управляет текущий пользователь."""
    allowed = get_managed_parking_ids(user, db)

    query = db.query(Parking)
    if allowed is not None:
        query = query.filter(Parking.id.in_(allowed))

    parkings = query.order_by(Parking.name).all()
    counts = count_spots(db, [p.id for p in parkings])
    return [to_parking_response(p, counts[p.id]) for p in parkings]


# ============================================================
# Парковочные места
# ============================================================

@router.get("/spots", response_model=list[SpotResponse])
def list_managed_spots(
    parking_id: Optional[int] = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_manager),
):
    """Места парковок сотрудника, включая отключённые."""
    allowed = get_managed_parking_ids(user, db)
    query = db.query(ParkingSpot)

    if allowed is not None:
        query = query.filter(ParkingSpot.parking_id.in_(allowed))

    if parking_id is not None:
        check_parking_access(user, parking_id, db)
        query = query.filter(ParkingSpot.parking_id == parking_id)

    return query.order_by(ParkingSpot.parking_id, ParkingSpot.spot_number).all()


@router.post("/spots", response_model=SpotResponse, status_code=status.HTTP_201_CREATED)
def create_spot(
    data: SpotCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_manager),
):
    parking = db.get(Parking, data.parking_id)
    if parking is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Парковка не найдена")

    check_parking_access(user, parking.id, db)

    spot = ParkingSpot(**data.model_dump(), status=SpotStatus.free)
    db.add(spot)
    commit_or_conflict(db)
    db.refresh(spot)
    return spot


@router.put("/spots/{spot_id}", response_model=SpotResponse)
def update_spot(
    spot_id: int,
    data: SpotUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_manager),
):
    """
    Изменение номера, зоны, координат, размеров и цены.
    Новая цена не влияет на уже оформленные брони:
    в них тариф зафиксирован при бронировании.
    """
    spot = get_spot_for_manager(spot_id, user, db)

    for field, value in data.model_dump(exclude_unset=True).items():
        if value is not None:
            setattr(spot, field, value)

    commit_or_conflict(db)
    db.refresh(spot)
    return spot


@router.put("/spots/{spot_id}/status", response_model=SpotResponse)
def update_spot_status(
    spot_id: int,
    data: SpotStatusUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_manager),
):
    """Отключить место (inactive) или включить его обратно (free)."""
    spot = get_spot_for_manager(spot_id, user, db)

    if data.status not in (SpotStatus.free, SpotStatus.inactive):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Статусы «забронировано» и «занято» устанавливаются бронированием",
        )

    if data.status == spot.status:
        return spot

    if data.status == SpotStatus.inactive:
        if spot.status in (SpotStatus.booked, SpotStatus.occupied) or has_active_bookings(spot.id, db):
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                "Место нельзя отключить: на него есть действующее бронирование",
            )
        spot.status = SpotStatus.inactive
        spot.inactive_reason = data.inactive_reason or "Отключено администратором"

    else:
        # Включить можно только отключённое место
        if spot.status != SpotStatus.inactive:
            raise HTTPException(status.HTTP_409_CONFLICT, "Место уже используется")
        spot.status = SpotStatus.free
        spot.inactive_reason = None

    db.commit()
    db.refresh(spot)
    return spot


@router.delete("/spots/{spot_id}")
def delete_spot(
    spot_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_manager),
):
    """
    Удаление возможно только у места без истории.
    Историю бронирований и нарушений удалять нельзя (ЛР № 1),
    поэтому такие места отключаются, а не удаляются.
    """
    spot = get_spot_for_manager(spot_id, user, db)

    has_history = (
        db.query(Booking.id).filter(Booking.spot_id == spot.id).first() is not None
        or db.query(Violation.id).filter(Violation.spot_id == spot.id).first() is not None
    )

    if has_history:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "У места есть история бронирований или нарушений. Отключите его вместо удаления",
        )

    db.delete(spot)
    db.commit()
    return {"message": f"Место {spot.spot_number} удалено"}
