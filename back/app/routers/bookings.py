from datetime import timedelta
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth import get_current_driver, get_current_user
from app.booking_service import (
    ACTIVE_STATUSES,
    ARRIVAL_TIMEOUT,
    EARLY_ENTRY,
    FREE_CANCEL_BEFORE,
    MAX_ADVANCE,
    PAYMENT_TIMEOUT,
    calculate_amount,
    now_utc,
    refresh_spot_status,
)
from app.database import get_db
from app.models import Booking, BookingStatus, ParkingSpot, SpotStatus, Transaction, User
from app.routers.admin import check_parking_access, get_managed_parking_ids, get_manager
from app.schemas import BookingCreate, BookingResponse, BusyInterval, CancelResponse

router = APIRouter(tags=["Бронирование"])


# ============================================================
# Вспомогательные функции
# ============================================================

def to_response(booking: Booking) -> BookingResponse:
    return BookingResponse(
        id=booking.id,
        user_id=booking.user_id,
        spot_id=booking.spot_id,
        spot_number=booking.spot.spot_number,
        parking_id=booking.spot.parking_id,
        parking_name=booking.spot.parking.name,
        vehicle_number=booking.vehicle_number,
        start_time=booking.start_time,
        end_time=booking.end_time,
        entered_at=booking.entered_at,
        exited_at=booking.exited_at,
        payment_expires_at=booking.payment_expires_at,
        price_per_hour=float(booking.price_per_hour),
        total_amount=float(booking.total_amount),
        status=booking.status,
        created_at=booking.created_at,
    )


def get_own_booking(booking_id: int, user: User, db: Session) -> Booking:
    """Бронь текущего пользователя с блокировкой строки до конца транзакции."""
    booking = (
        db.query(Booking)
        .filter(Booking.id == booking_id, Booking.user_id == user.id)
        .with_for_update()
        .first()
    )
    if booking is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Бронирование не найдено")
    return booking


def fail(db: Session, code: int, message: str):
    """Сохранить изменения (например, истечение брони) и вернуть ошибку."""
    db.commit()
    raise HTTPException(code, message)


def paid_amount(booking_id: int, db: Session) -> Decimal:
    """Оплачено за вычетом уже сделанных возвратов."""
    rows = (
        db.query(Transaction.type, func.coalesce(func.sum(Transaction.amount), 0))
        .filter(Transaction.booking_id == booking_id, Transaction.status == "succeeded")
        .group_by(Transaction.type)
        .all()
    )
    totals = {row[0]: Decimal(row[1]) for row in rows}
    return totals.get("payment", Decimal(0)) - totals.get("refund", Decimal(0))


# ============================================================
# Водитель
# ============================================================

@router.post("/bookings", response_model=BookingResponse, status_code=status.HTTP_201_CREATED)
def create_booking(
    data: BookingCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_driver),
):
    """Создать бронь. После создания есть 5 минут на оплату."""
    now = now_utc()

    # «Сейчас» с формы может отстать на несколько секунд — допускаем 5 минут
    if data.start_time < now - timedelta(minutes=5):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Время начала уже прошло")
    if data.start_time > now + MAX_ADVANCE:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Бронировать можно не более чем на 7 дней вперёд")

    start = max(data.start_time, now)
    end = start + timedelta(minutes=data.duration_minutes)

    vehicle = data.vehicle_number or user.vehicle_number
    if not vehicle:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Укажите номер автомобиля")

    has_active = (
        db.query(Booking.id)
        .filter(Booking.user_id == user.id, Booking.status.in_(ACTIVE_STATUSES))
        .first()
    )
    if has_active:
        raise HTTPException(status.HTTP_409_CONFLICT, "У вас уже есть активное бронирование")

    # Блокировка места: параллельные брони одного места выполняются по очереди
    spot = db.query(ParkingSpot).filter(ParkingSpot.id == data.spot_id).with_for_update().first()
    if spot is None or not spot.parking.is_active:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Парковочное место не найдено")
    if spot.status == SpotStatus.inactive:
        raise HTTPException(status.HTTP_409_CONFLICT, "Место отключено")

    booking = Booking(
        spot_id=spot.id,
        user_id=user.id,
        vehicle_number=vehicle,
        start_time=start,
        end_time=end,
        price_per_hour=spot.price_per_hour,
        total_amount=calculate_amount(spot.price_per_hour, start, end),
        status=BookingStatus.pending_payment,
        payment_expires_at=now + PAYMENT_TIMEOUT,
    )
    db.add(booking)

    try:
        # Здесь сработает ограничение EXCLUDE из init.sql, если время пересекается
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Место уже забронировано на выбранное время")

    refresh_spot_status(db, spot, now)
    db.commit()
    db.refresh(booking)
    return to_response(booking)


@router.post("/bookings/{booking_id}/pay", response_model=BookingResponse)
def pay_booking(
    booking_id: int,
    fail_payment: bool = False,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_driver),
):
    """
    Демо-оплата без реальных списаний.
    ?fail_payment=true — имитация отказа банка (ЛР № 2, сценарий 12а).
    """
    now = now_utc()
    booking = get_own_booking(booking_id, user, db)

    if booking.status != BookingStatus.pending_payment:
        raise HTTPException(status.HTTP_409_CONFLICT, "Бронирование не ожидает оплаты")

    if booking.payment_expires_at and booking.payment_expires_at < now:
        booking.status = BookingStatus.expired
        refresh_spot_status(db, booking.spot, now)
        fail(db, status.HTTP_409_CONFLICT, "Время на оплату истекло. Забронируйте место заново")

    if fail_payment:
        db.add(Transaction(booking_id=booking.id, amount=booking.total_amount, type="payment", status="failed"))
        fail(db, status.HTTP_402_PAYMENT_REQUIRED, "Оплата не прошла. Повторите попытку")

    db.add(Transaction(booking_id=booking.id, amount=booking.total_amount, type="payment", status="succeeded"))
    booking.status = BookingStatus.confirmed
    refresh_spot_status(db, booking.spot, now)
    db.commit()
    db.refresh(booking)
    return to_response(booking)


@router.post("/bookings/{booking_id}/cancel", response_model=CancelResponse)
def cancel_booking(
    booking_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_driver),
):
    """Отмена. Деньги возвращаются, если до начала больше часа."""
    now = now_utc()
    booking = get_own_booking(booking_id, user, db)
    refund = Decimal(0)

    if booking.status == BookingStatus.parked:
        raise HTTPException(status.HTTP_409_CONFLICT, "Автомобиль уже на парковке. Завершите парковку")

    if booking.status not in (BookingStatus.pending_payment, BookingStatus.confirmed):
        raise HTTPException(status.HTTP_409_CONFLICT, "Бронирование уже завершено или отменено")

    if booking.status == BookingStatus.confirmed and now <= booking.start_time - FREE_CANCEL_BEFORE:
        refund = paid_amount(booking.id, db)
        if refund > 0:
            # Демо-возврат: сразу успешный
            db.add(Transaction(booking_id=booking.id, amount=refund, type="refund", status="succeeded"))

    booking.status = BookingStatus.cancelled
    refresh_spot_status(db, booking.spot, now)
    db.commit()
    db.refresh(booking)

    if refund > 0:
        message = f"Бронирование отменено. Возвращено {refund} ₽"
    elif booking.total_amount > 0 and paid_amount(booking.id, db) > 0:
        message = "Бронирование отменено. До начала меньше часа — деньги не возвращаются"
    else:
        message = "Бронирование отменено"

    return CancelResponse(booking=to_response(booking), refunded_amount=float(refund), message=message)


@router.post("/bookings/{booking_id}/enter", response_model=BookingResponse)
def enter(
    booking_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_driver),
):
    """Въезд: с 15 минут до начала и до 15 минут после начала брони."""
    now = now_utc()
    booking = get_own_booking(booking_id, user, db)

    if booking.status != BookingStatus.confirmed:
        raise HTTPException(status.HTTP_409_CONFLICT, "Въезд возможен только по оплаченной брони")

    if now < booking.start_time - EARLY_ENTRY:
        raise HTTPException(status.HTTP_409_CONFLICT, "Въезд доступен не раньше чем за 15 минут до начала")

    if now > booking.start_time + ARRIVAL_TIMEOUT:
        booking.status = BookingStatus.expired
        refresh_spot_status(db, booking.spot, now)
        fail(db, status.HTTP_409_CONFLICT, "Бронирование истекло: вы опоздали более чем на 15 минут")

    # Предыдущий водитель задержался на месте
    other_parked = (
        db.query(Booking.id)
        .filter(Booking.spot_id == booking.spot_id, Booking.status == BookingStatus.parked)
        .first()
    )
    if other_parked:
        raise HTTPException(status.HTTP_409_CONFLICT, "Место ещё занято. Обратитесь к администратору парковки")

    booking.status = BookingStatus.parked
    booking.entered_at = now
    refresh_spot_status(db, booking.spot, now)
    db.commit()
    db.refresh(booking)
    return to_response(booking)


@router.post("/bookings/{booking_id}/exit", response_model=BookingResponse)
def leave(
    booking_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_driver),
):
    now = now_utc()
    booking = get_own_booking(booking_id, user, db)

    if booking.status != BookingStatus.parked:
        raise HTTPException(status.HTTP_409_CONFLICT, "Автомобиль не на парковке")

    booking.status = BookingStatus.completed
    booking.exited_at = now
    refresh_spot_status(db, booking.spot, now)
    db.commit()
    db.refresh(booking)
    return to_response(booking)


@router.get("/bookings/my", response_model=list[BookingResponse])
def my_bookings(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """История бронирований (последние 50)."""
    bookings = (
        db.query(Booking)
        .filter(Booking.user_id == user.id)
        .order_by(Booking.created_at.desc())
        .limit(50)
        .all()
    )
    return [to_response(b) for b in bookings]


@router.get("/bookings/my/active", response_model=Optional[BookingResponse])
def my_active_booking(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Текущая бронь — чтобы восстановить её после обновления страницы."""
    booking = (
        db.query(Booking)
        .filter(Booking.user_id == user.id, Booking.status.in_(ACTIVE_STATUSES))
        .order_by(Booking.start_time)
        .first()
    )
    return to_response(booking) if booking else None


@router.get("/spots/{spot_id}/schedule", response_model=list[BusyInterval])
def spot_schedule(
    spot_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Занятые интервалы места — чтобы показать водителю, когда оно свободно."""
    if db.get(ParkingSpot, spot_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Парковочное место не найдено")

    bookings = (
        db.query(Booking)
        .filter(
            Booking.spot_id == spot_id,
            Booking.status.in_(ACTIVE_STATUSES),
            Booking.end_time > now_utc(),
        )
        .order_by(Booking.start_time)
        .all()
    )
    return [BusyInterval(start_time=b.start_time, end_time=b.end_time) for b in bookings]


# ============================================================
# Сотрудники парковки
# ============================================================

@router.get("/admin/bookings", response_model=list[BookingResponse])
def parking_bookings(
    parking_id: Optional[int] = None,
    booking_status: Optional[BookingStatus] = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_manager),
):
    """Брони парковок сотрудника (последние 100)."""
    query = db.query(Booking).join(ParkingSpot, Booking.spot_id == ParkingSpot.id)

    allowed = get_managed_parking_ids(user, db)
    if allowed is not None:
        query = query.filter(ParkingSpot.parking_id.in_(allowed))

    if parking_id is not None:
        check_parking_access(user, parking_id, db)
        query = query.filter(ParkingSpot.parking_id == parking_id)

    if booking_status is not None:
        query = query.filter(Booking.status == booking_status)

    bookings = query.order_by(Booking.start_time.desc()).limit(100).all()
    return [to_response(b) for b in bookings]
