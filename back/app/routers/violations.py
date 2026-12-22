"""
Нарушения и подтверждение автомобиля на месте (ЛР № 2, № 4).

Водитель сообщает о нарушении.
Сотрудник парковки проверяет автомобиль, фиксирует и обрабатывает нарушения.
"""

from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import get_current_driver, require_roles
from app.booking_service import EARLY_ENTRY, now_utc, refresh_spot_status
from app.database import get_db
from app.models import (
    Booking,
    BookingStatus,
    ParkingSpot,
    RecognitionTask,
    SpotStatus,
    User,
    UserRole,
    Violation,
)
from app.routers.admin import check_parking_access, get_managed_parking_ids, has_active_bookings
from app.routers.bookings import to_response as booking_response
from app.schemas import (
    SpotResponse,
    VehicleCheck,
    VehicleCheckResponse,
    ViolationAction,
    ViolationCreate,
    ViolationReport,
    ViolationResolve,
    ViolationResponse,
)

router = APIRouter(tags=["Нарушения"])

# Сотрудники, которые работают с нарушениями
get_staff = require_roles(UserRole.guard, UserRole.admin, UserRole.owner, UserRole.system_admin)


# ============================================================
# Вспомогательные функции
# ============================================================

def to_response(violation: Violation, spot: ParkingSpot) -> ViolationResponse:
    return ViolationResponse(
        id=violation.id,
        spot_id=violation.spot_id,
        spot_number=spot.spot_number,
        parking_id=spot.parking_id,
        reporter_id=violation.reporter_id,
        admin_id=violation.admin_id,
        detected_plate=violation.detected_plate,
        booked_plate=violation.booked_plate,
        description=violation.description,
        photo_url=violation.photo_url,
        guard_action=violation.guard_action,
        resolved=violation.resolved,
        timestamp=violation.timestamp,
    )


def get_spot_or_404(spot_id: int, db: Session, lock: bool = False) -> ParkingSpot:
    query = db.query(ParkingSpot).filter(ParkingSpot.id == spot_id)
    if lock:
        query = query.with_for_update()
    spot = query.first()
    if spot is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Парковочное место не найдено")
    return spot


def current_booking(db: Session, spot_id: int, now: datetime) -> Optional[Booking]:
    """
    Бронь, которой сейчас принадлежит место:
    автомобиль уже стоит (parked) или ожидается к въезду (confirmed).
    """
    parked = (
        db.query(Booking)
        .filter(Booking.spot_id == spot_id, Booking.status == BookingStatus.parked)
        .first()
    )
    if parked:
        return parked

    return (
        db.query(Booking)
        .filter(
            Booking.spot_id == spot_id,
            Booking.status == BookingStatus.confirmed,
            Booking.start_time <= now + EARLY_ENTRY,
            Booking.end_time > now,
        )
        .order_by(Booking.start_time)
        .first()
    )


def make_description(spot: ParkingSpot, detected: str, booked: Optional[str]) -> str:
    if booked:
        return f"На месте {spot.spot_number} автомобиль {detected}, место забронировано для {booked}"
    if spot.status == SpotStatus.inactive:
        return f"Автомобиль {detected} на отключённом месте {spot.spot_number}"
    return f"Автомобиль {detected} на месте {spot.spot_number} без бронирования"


def create_violation(
    db: Session,
    spot: ParkingSpot,
    reporter: User,
    detected: str,
    booked: Optional[str],
    description: Optional[str] = None,
    photo_url: Optional[str] = None,
) -> Violation:
    violation = Violation(
        spot_id=spot.id,
        reporter_id=reporter.id,
        detected_plate=detected,
        booked_plate=booked,
        description=description or make_description(spot, detected, booked),
        photo_url=photo_url,
        resolved=False,
    )
    db.add(violation)
    db.commit()
    db.refresh(violation)
    return violation


def recognition_photo(db: Session, recognition_id: Optional[int], spot: ParkingSpot) -> Optional[str]:
    """Адрес фото из задачи распознавания (ЛР № 5). Фото должно относиться к этому месту."""
    if recognition_id is None:
        return None

    task = db.get(RecognitionTask, recognition_id)
    if task is None or task.spot_id != spot.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Фото сделано для другого места")

    return f"/api/guard/recognitions/{task.id}/photo"


# ============================================================
# Водитель
# ============================================================

@router.post("/violations", response_model=ViolationResponse, status_code=status.HTTP_201_CREATED)
def report_violation(
    data: ViolationReport,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_driver),
):
    """Водитель сообщает о нарушении (ЛР № 2). Сотрудник парковки его проверит."""
    spot = get_spot_or_404(data.spot_id, db)
    if not spot.parking.is_active:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Парковочное место не найдено")

    duplicate = (
        db.query(Violation.id)
        .filter(
            Violation.spot_id == spot.id,
            Violation.reporter_id == user.id,
            Violation.resolved.is_(False),
        )
        .first()
    )
    if duplicate:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Вы уже сообщили о нарушении на этом месте. Сообщение на рассмотрении",
        )

    booking = current_booking(db, spot.id, now_utc())
    booked_plate = booking.vehicle_number if booking else None

    if data.detected_plate and data.detected_plate == booked_plate:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Этот автомобиль стоит на месте по бронированию — нарушения нет",
        )

    violation = Violation(
        spot_id=spot.id,
        reporter_id=user.id,
        detected_plate=data.detected_plate,
        booked_plate=booked_plate,
        description=data.description,
        resolved=False,
    )
    db.add(violation)
    db.commit()
    db.refresh(violation)
    return to_response(violation, spot)


@router.get("/violations/my", response_model=list[ViolationResponse])
def my_reports(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_driver),
):
    rows = (
        db.query(Violation, ParkingSpot)
        .join(ParkingSpot, Violation.spot_id == ParkingSpot.id)
        .filter(Violation.reporter_id == user.id)
        .order_by(Violation.timestamp.desc())
        .limit(50)
        .all()
    )
    return [to_response(v, s) for v, s in rows]


# ============================================================
# Сотрудники парковки
# ============================================================

@router.get("/guard/spots", response_model=list[SpotResponse])
def guard_spots(
    db: Session = Depends(get_db),
    user: User = Depends(get_staff),
):
    """
    Места парковок сотрудника — для выбора в формах проверки и нарушения.
    Охранник не имеет доступа к /admin/spots (не редактирует места).
    """
    query = db.query(ParkingSpot)

    allowed = get_managed_parking_ids(user, db)
    if allowed is not None:
        query = query.filter(ParkingSpot.parking_id.in_(allowed))

    return query.order_by(ParkingSpot.parking_id, ParkingSpot.spot_number).all()


@router.get("/guard/violations", response_model=list[ViolationResponse])
def list_violations(
    resolved: Optional[bool] = None,
    parking_id: Optional[int] = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_staff),
):
    """
    Нарушения своих парковок.
    ?resolved=false — только необработанные.
    Необработанные идут первыми.
    """
    query = db.query(Violation, ParkingSpot).join(ParkingSpot, Violation.spot_id == ParkingSpot.id)

    allowed = get_managed_parking_ids(user, db)
    if allowed is not None:
        query = query.filter(ParkingSpot.parking_id.in_(allowed))

    if parking_id is not None:
        check_parking_access(user, parking_id, db)
        query = query.filter(ParkingSpot.parking_id == parking_id)

    if resolved is not None:
        query = query.filter(Violation.resolved.is_(resolved))

    rows = query.order_by(Violation.resolved, Violation.timestamp.desc()).limit(200).all()
    return [to_response(v, s) for v, s in rows]


@router.post("/guard/violations", response_model=ViolationResponse, status_code=status.HTTP_201_CREATED)
def create_violation_manually(
    data: ViolationCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_staff),
):
    """Сотрудник фиксирует нарушение вручную."""
    spot = get_spot_or_404(data.spot_id, db)
    check_parking_access(user, spot.parking_id, db)

    booking = current_booking(db, spot.id, now_utc())
    booked_plate = booking.vehicle_number if booking else None

    # ЛР № 4: фактический номер должен отличаться от ожидаемого
    if data.detected_plate == booked_plate:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Номер совпадает с бронированием — это не нарушение",
        )

    violation = create_violation(db, spot, user, data.detected_plate, booked_plate, data.description)
    return to_response(violation, spot)


@router.post("/guard/spots/{spot_id}/check", response_model=VehicleCheckResponse)
def check_vehicle(
    spot_id: int,
    data: VehicleCheck,
    db: Session = Depends(get_db),
    user: User = Depends(get_staff),
):
    """
    Проверка автомобиля на месте (ЛР № 4, «Подтверждение парковочного места»).
    Номер совпал с бронью — въезд подтверждается.
    Не совпал или брони нет — создаётся нарушение (с фото, если оно было распознано).
    """
    now = now_utc()
    spot = get_spot_or_404(spot_id, db, lock=True)
    check_parking_access(user, spot.parking_id, db)

    # Проверяем фото заранее: ошибка не должна оставить частично выполненную проверку
    photo = recognition_photo(db, data.recognition_id, spot)

    booking = current_booking(db, spot.id, now)

    if booking and booking.vehicle_number == data.detected_plate and spot.status != SpotStatus.inactive:
        if booking.status == BookingStatus.confirmed:
            booking.status = BookingStatus.parked
            booking.entered_at = now
            refresh_spot_status(db, spot, now)
            message = "Номер совпадает с бронированием. Въезд подтверждён"
        else:
            message = "Номер совпадает с бронированием"

        db.commit()
        db.refresh(booking)
        return VehicleCheckResponse(result="match", message=message, booking=booking_response(booking))

    booked_plate = booking.vehicle_number if booking else None
    violation = create_violation(db, spot, user, data.detected_plate, booked_plate, photo_url=photo)

    return VehicleCheckResponse(
        result="violation",
        message=f"Зафиксировано нарушение №{violation.id}",
        violation=to_response(violation, spot),
    )


@router.post("/guard/violations/{violation_id}/resolve", response_model=ViolationResponse)
def resolve_violation(
    violation_id: int,
    data: ViolationResolve,
    db: Session = Depends(get_db),
    user: User = Depends(get_staff),
):
    """Обработка нарушения (ЛР № 2): предупредить, заблокировать место, эвакуатор, отклонить."""
    violation = (
        db.query(Violation)
        .filter(Violation.id == violation_id)
        .with_for_update()
        .first()
    )
    if violation is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Нарушение не найдено")

    spot = db.get(ParkingSpot, violation.spot_id)
    check_parking_access(user, spot.parking_id, db)

    if violation.resolved:
        raise HTTPException(status.HTTP_409_CONFLICT, "Нарушение уже обработано")

    if data.action == ViolationAction.block_spot:
        if has_active_bookings(spot.id, db):
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                "Место нельзя заблокировать: на него есть бронирования. Выберите другое действие",
            )
        spot.status = SpotStatus.inactive
        spot.inactive_reason = f"Заблокировано: нарушение №{violation.id}"

    violation.guard_action = data.action.value
    violation.admin_id = user.id
    violation.resolved = True

    if data.comment and data.comment.strip():
        violation.description = (
            f"{violation.description or ''}\nКомментарий сотрудника: {data.comment.strip()}"
        ).strip()

    db.commit()
    db.refresh(violation)
    return to_response(violation, spot)
