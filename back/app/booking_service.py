"""
Правила бронирования и фоновая обработка броней.
"""

import asyncio
import logging
import os
from datetime import datetime, timedelta, timezone
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models import Booking, BookingStatus, ParkingSpot, SpotStatus

logger = logging.getLogger("smart_parking.bookings")


# ============================================================
# Настройки (можно переопределить в .env.mvp)
# ============================================================

def _minutes(name: str, default: int) -> timedelta:
    return timedelta(minutes=int(os.getenv(name, str(default))))


PAYMENT_TIMEOUT = _minutes("PAYMENT_TIMEOUT_MINUTES", 5)        # время на оплату
ARRIVAL_TIMEOUT = _minutes("ARRIVAL_TIMEOUT_MINUTES", 15)       # допустимое опоздание
EARLY_ENTRY = _minutes("EARLY_ENTRY_MINUTES", 15)               # въезд раньше начала
FREE_CANCEL_BEFORE = _minutes("FREE_CANCEL_BEFORE_MINUTES", 60) # возврат при отмене за час

MIN_DURATION_MINUTES = 30
MAX_DURATION_MINUTES = 24 * 60
MAX_ADVANCE = timedelta(days=7)

CHECK_INTERVAL_SECONDS = int(os.getenv("BOOKING_CHECK_INTERVAL_SECONDS", "30"))

# Брони, которые занимают место
ACTIVE_STATUSES = (
    BookingStatus.pending_payment,
    BookingStatus.confirmed,
    BookingStatus.parked,
)


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


# ============================================================
# Стоимость
# ============================================================

def calculate_amount(price_per_hour, start: datetime, end: datetime) -> Decimal:
    """Стоимость за выбранный период, поминутно."""
    minutes = Decimal(int((end - start).total_seconds() // 60))
    amount = Decimal(price_per_hour) * minutes / Decimal(60)
    return amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


# ============================================================
# Статус места
# ============================================================

def current_spot_status(db: Session, spot: ParkingSpot, now: datetime) -> SpotStatus:
    """
    Статус места на текущий момент:
      inactive — отключено администратором;
      occupied — на месте стоит автомобиль;
      booked   — бронь начинается в ближайшие 15 минут или уже идёт;
      free     — свободно.
    """
    if spot.status == SpotStatus.inactive:
        return SpotStatus.inactive

    parked = (
        db.query(Booking.id)
        .filter(Booking.spot_id == spot.id, Booking.status == BookingStatus.parked)
        .first()
    )
    if parked:
        return SpotStatus.occupied

    booked = (
        db.query(Booking.id)
        .filter(
            Booking.spot_id == spot.id,
            Booking.status.in_((BookingStatus.pending_payment, BookingStatus.confirmed)),
            Booking.start_time <= now + EARLY_ENTRY,
            Booking.end_time > now,
        )
        .first()
    )
    return SpotStatus.booked if booked else SpotStatus.free


def refresh_spot_status(db: Session, spot: ParkingSpot, now: datetime | None = None) -> None:
    new_status = current_spot_status(db, spot, now or now_utc())
    if spot.status != new_status:
        spot.status = new_status


# ============================================================
# Просроченные брони
# ============================================================

def expire_overdue(db: Session, now: datetime) -> int:
    """Отмена неоплаченных и неиспользованных броней."""
    count = 0

    # Не оплачены за 5 минут
    unpaid = (
        db.query(Booking)
        .filter(
            Booking.status == BookingStatus.pending_payment,
            Booking.payment_expires_at.isnot(None),
            Booking.payment_expires_at < now,
        )
        .all()
    )

    # Оплачены, но водитель не приехал за 15 минут после начала
    no_show = (
        db.query(Booking)
        .filter(
            Booking.status == BookingStatus.confirmed,
            Booking.start_time + ARRIVAL_TIMEOUT < now,
        )
        .all()
    )

    for booking in unpaid + no_show:
        booking.status = BookingStatus.expired
        count += 1

    return count


def process_bookings() -> None:
    """Один проход фоновой задачи."""
    with SessionLocal() as db:
        now = now_utc()
        expired = expire_overdue(db, now)
        db.flush()

        for spot in db.query(ParkingSpot).filter(ParkingSpot.status != SpotStatus.inactive).all():
            refresh_spot_status(db, spot, now)

        db.commit()

        if expired:
            logger.info("Просрочено бронирований: %s", expired)


async def booking_worker() -> None:
    """Фоновая задача. Ошибка одного прохода не останавливает следующие."""
    logger.info("Фоновая обработка бронирований запущена (каждые %s сек.)", CHECK_INTERVAL_SECONDS)

    while True:
        try:
            await asyncio.to_thread(process_bookings)
        except Exception:
            logger.exception("Ошибка фоновой обработки бронирований")

        await asyncio.sleep(CHECK_INTERVAL_SECONDS)
