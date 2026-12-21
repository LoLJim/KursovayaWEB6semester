"""
Статистика для владельца, администратора и городских властей (ЛР № 2).
Дни и часы считаются по местному времени парковки.
"""

import csv
import io
import os
from collections import Counter, defaultdict
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from typing import Literal, Optional
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.auth import require_roles
from app.booking_service import ACTIVE_STATUSES, now_utc
from app.database import get_db
from app.models import (
    Booking,
    BookingStatus,
    Parking,
    ParkingSpot,
    SpotStatus,
    Transaction,
    User,
    UserRole,
    Violation,
)
from app.routers.admin import check_parking_access, get_managed_parking_ids
from app.schemas import (
    CityStats,
    OccupancyDay,
    OccupancyHour,
    OccupancyStats,
    RevenueDay,
    RevenueStats,
    StatsPeriod,
    SummaryStats,
    ViolationDay,
    ViolationSpotStats,
    ViolationStats,
)

router = APIRouter(prefix="/stats", tags=["Статистика"])

# Кострома живёт по московскому времени
LOCAL_TZ_NAME = os.getenv("PARKING_TIMEZONE", "Europe/Moscow")
LOCAL_TZ = ZoneInfo(LOCAL_TZ_NAME)

# Комиссия сервиса с выручки парковки, %
COMMISSION_PERCENT = Decimal(os.getenv("SERVICE_COMMISSION_PERCENT", "5"))

# Брони, по которым место реально использовалось или будет использовано
USED_STATUSES = (BookingStatus.confirmed, BookingStatus.parked, BookingStatus.completed)

FINANCE_ROLES = (UserRole.owner, UserRole.system_admin)

get_stats_user = require_roles(UserRole.admin, UserRole.owner, UserRole.system_admin)
get_finance_user = require_roles(*FINANCE_ROLES)
get_city_user = require_roles(UserRole.city, UserRole.system_admin)

DaysParam = Query(30, ge=1, le=365, description="Период в днях, включая сегодня")


# ============================================================
# Вспомогательные функции
# ============================================================

def get_parking_ids(user: User, parking_id: Optional[int], db: Session) -> Optional[list[int]]:
    """Парковки для отчёта. None — все парковки."""
    if parking_id is not None:
        check_parking_access(user, parking_id, db)
        return [parking_id]
    return get_managed_parking_ids(user, db)


def only_parkings(query, column, ids: Optional[list[int]]):
    return query if ids is None else query.filter(column.in_(ids))


def make_period(days: int) -> tuple[StatsPeriod, datetime]:
    """Период и момент его начала (местная полночь первого дня)."""
    today = now_utc().astimezone(LOCAL_TZ).date()
    date_from = today - timedelta(days=days - 1)
    start = datetime.combine(date_from, time.min, tzinfo=LOCAL_TZ)
    return StatsPeriod(date_from=date_from, date_to=today, days=days), start


def all_days(period: StatsPeriod) -> list[date]:
    return [period.date_from + timedelta(days=i) for i in range(period.days)]


def local_day(column):
    """Дата по местному времени в SQL."""
    return func.date(func.timezone(LOCAL_TZ_NAME, column))


def money(value) -> float:
    return float(Decimal(value).quantize(Decimal("0.01")))


def spot_counts(db: Session, ids: Optional[list[int]]) -> dict[str, int]:
    """Места действующих парковок по статусам."""
    query = (
        db.query(ParkingSpot.status, func.count(ParkingSpot.id))
        .join(Parking, ParkingSpot.parking_id == Parking.id)
        .filter(Parking.is_active.is_(True))
    )
    query = only_parkings(query, ParkingSpot.parking_id, ids)

    counts = {s.value: 0 for s in SpotStatus}
    for spot_status, count in query.group_by(ParkingSpot.status).all():
        counts[spot_status.value] = count
    return counts


def count_parkings(db: Session, ids: Optional[list[int]]) -> int:
    query = db.query(func.count(Parking.id)).filter(Parking.is_active.is_(True))
    return only_parkings(query, Parking.id, ids).scalar()


# ============================================================
# Расчёт отчётов
# ============================================================

def build_occupancy(db: Session, ids: Optional[list[int]], days: int) -> OccupancyStats:
    """Загруженность по фактическому времени стоянки (въезд → выезд)."""
    period, start = make_period(days)
    now = now_utc()
    now_local = now.astimezone(LOCAL_TZ)

    counts = spot_counts(db, ids)
    active = counts["free"] + counts["booked"] + counts["occupied"]

    # Брони, стоянка по которым пересекается с периодом
    query = (
        db.query(Booking)
        .join(ParkingSpot, Booking.spot_id == ParkingSpot.id)
        .filter(
            Booking.entered_at.isnot(None),
            Booking.entered_at < now,
            or_(Booking.exited_at.is_(None), Booking.exited_at > start),
        )
    )
    query = only_parkings(query, ParkingSpot.parking_id, ids)

    minutes_by_day: dict[date, float] = defaultdict(float)
    minutes_by_hour: dict[int, float] = defaultdict(float)

    # Раскладываем каждую стоянку по часам
    for booking in query.all():
        cursor = max(booking.entered_at, start)
        finish = min(booking.exited_at or now, now)

        while cursor < finish:
            local = cursor.astimezone(LOCAL_TZ)
            next_hour = local.replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)
            segment_end = min(finish, next_hour)
            minutes = (segment_end - cursor).total_seconds() / 60

            minutes_by_day[local.date()] += minutes
            minutes_by_hour[local.hour] += minutes
            cursor = segment_end

    # Количество броней по дню начала
    day = local_day(Booking.start_time)
    bookings_query = (
        db.query(day, func.count(Booking.id))
        .join(ParkingSpot, Booking.spot_id == ParkingSpot.id)
        .filter(Booking.start_time >= start, Booking.status.in_(USED_STATUSES))
    )
    bookings_query = only_parkings(bookings_query, ParkingSpot.parking_id, ids)
    bookings_by_day = dict(bookings_query.group_by(day).all())

    day_rows = []
    for d in all_days(period):
        # Сегодня считаем только прошедшие часы
        hours = 24 if d < period.date_to else max(now_local.hour + now_local.minute / 60, 1 / 60)
        capacity = active * hours * 60
        minutes = minutes_by_day.get(d, 0)

        day_rows.append(OccupancyDay(
            day=d,
            bookings=bookings_by_day.get(d, 0),
            occupied_hours=round(minutes / 60, 1),
            occupancy_percent=round(minutes / capacity * 100, 1) if capacity else 0,
        ))

    hour_rows = []
    for h in range(24):
        # Сегодняшний час ещё не наступил — его не учитываем
        n_days = days - 1 if h > now_local.hour else days
        average = minutes_by_hour.get(h, 0) / 60 / max(n_days, 1)

        hour_rows.append(OccupancyHour(
            hour=h,
            average_occupied_spots=round(average, 2),
            occupancy_percent=round(average / active * 100, 1) if active else 0,
        ))

    peak_hour = max(minutes_by_hour, key=minutes_by_hour.get) if minutes_by_hour else None

    return OccupancyStats(
        period=period,
        active_spots=active,
        days=day_rows,
        hours=hour_rows,
        peak_hour=peak_hour,
    )


def build_revenue(db: Session, ids: Optional[list[int]], days: int) -> RevenueStats:
    """Выручка по успешным транзакциям, возвраты вычитаются."""
    period, start = make_period(days)

    day = local_day(Transaction.created_at)
    query = (
        db.query(day, Transaction.type, func.count(Transaction.id), func.sum(Transaction.amount))
        .join(Booking, Transaction.booking_id == Booking.id)
        .join(ParkingSpot, Booking.spot_id == ParkingSpot.id)
        .filter(Transaction.status == "succeeded", Transaction.created_at >= start)
    )
    query = only_parkings(query, ParkingSpot.parking_id, ids)

    by_day = defaultdict(lambda: {"payments": 0, "gross": Decimal(0), "refunds": Decimal(0)})
    for d, tx_type, count, amount in query.group_by(day, Transaction.type).all():
        if tx_type == "payment":
            by_day[d]["payments"] += count
            by_day[d]["gross"] += amount
        else:
            by_day[d]["refunds"] += amount

    day_rows = []
    for d in all_days(period):
        row = by_day[d]
        day_rows.append(RevenueDay(
            day=d,
            payments=row["payments"],
            gross=money(row["gross"]),
            refunds=money(row["refunds"]),
            net=money(row["gross"] - row["refunds"]),
        ))

    payments = sum(r["payments"] for r in by_day.values())
    gross = sum((r["gross"] for r in by_day.values()), Decimal(0))
    refunds = sum((r["refunds"] for r in by_day.values()), Decimal(0))
    net = gross - refunds
    total_spots = sum(spot_counts(db, ids).values())
    commission = net * COMMISSION_PERCENT / 100

    return RevenueStats(
        period=period,
        payments_count=payments,
        gross=money(gross),
        refunds=money(refunds),
        net=money(net),
        average_check=money(gross / payments) if payments else 0,
        revenue_per_spot=money(net / total_spots) if total_spots else 0,
        commission_percent=float(COMMISSION_PERCENT),
        commission=money(commission),
        owner_income=money(net - commission),
        days=day_rows,
    )


def build_violations(db: Session, ids: Optional[list[int]], days: int) -> ViolationStats:
    period, start = make_period(days)

    query = (
        db.query(Violation, ParkingSpot.spot_number)
        .join(ParkingSpot, Violation.spot_id == ParkingSpot.id)
        .filter(Violation.timestamp >= start)
    )
    rows = only_parkings(query, ParkingSpot.parking_id, ids).all()

    by_action = Counter(v.guard_action for v, _ in rows if v.resolved and v.guard_action)
    by_spot = Counter((v.spot_id, number) for v, number in rows)
    by_day = Counter(v.timestamp.astimezone(LOCAL_TZ).date() for v, _ in rows)
    resolved = sum(1 for v, _ in rows if v.resolved)

    return ViolationStats(
        period=period,
        total=len(rows),
        open=len(rows) - resolved,
        resolved=resolved,
        by_action=dict(by_action),
        top_spots=[
            ViolationSpotStats(spot_id=spot_id, spot_number=number, count=count)
            for (spot_id, number), count in by_spot.most_common(5)
        ],
        days=[ViolationDay(day=d, count=by_day.get(d, 0)) for d in all_days(period)],
    )


# ============================================================
# Эндпоинты
# ============================================================

@router.get("/summary", response_model=SummaryStats)
def summary(
    parking_id: Optional[int] = None,
    days: int = DaysParam,
    db: Session = Depends(get_db),
    user: User = Depends(get_stats_user),
):
    """Сводка для главной страницы кабинета."""
    ids = get_parking_ids(user, parking_id, db)
    period, start = make_period(days)
    counts = spot_counts(db, ids)

    query = (
        db.query(Booking.status, func.count(Booking.id))
        .join(ParkingSpot, Booking.spot_id == ParkingSpot.id)
        .filter(Booking.created_at >= start)
    )
    by_status = dict(only_parkings(query, ParkingSpot.parking_id, ids).group_by(Booking.status).all())

    open_query = (
        db.query(func.count(Violation.id))
        .join(ParkingSpot, Violation.spot_id == ParkingSpot.id)
        .filter(Violation.resolved.is_(False))
    )
    open_violations = only_parkings(open_query, ParkingSpot.parking_id, ids).scalar()

    # Администратор финансы не видит
    net_revenue = build_revenue(db, ids, days).net if user.role in FINANCE_ROLES else None

    return SummaryStats(
        period=period,
        parkings=count_parkings(db, ids),
        total_spots=sum(counts.values()),
        free_spots=counts["free"],
        booked_spots=counts["booked"],
        occupied_spots=counts["occupied"],
        inactive_spots=counts["inactive"],
        bookings=sum(by_status.values()),
        completed_bookings=by_status.get(BookingStatus.completed, 0),
        cancelled_bookings=by_status.get(BookingStatus.cancelled, 0),
        expired_bookings=by_status.get(BookingStatus.expired, 0),
        net_revenue=net_revenue,
        open_violations=open_violations,
    )


@router.get("/occupancy", response_model=OccupancyStats)
def occupancy(
    parking_id: Optional[int] = None,
    days: int = Query(7, ge=1, le=90),
    db: Session = Depends(get_db),
    user: User = Depends(get_stats_user),
):
    """Загруженность по дням и по часам суток, пиковый час."""
    return build_occupancy(db, get_parking_ids(user, parking_id, db), days)


@router.get("/revenue", response_model=RevenueStats)
def revenue(
    parking_id: Optional[int] = None,
    days: int = DaysParam,
    db: Session = Depends(get_db),
    user: User = Depends(get_finance_user),
):
    """Выручка, возвраты, средний чек, доход на место, комиссия."""
    return build_revenue(db, get_parking_ids(user, parking_id, db), days)


@router.get("/violations", response_model=ViolationStats)
def violations(
    parking_id: Optional[int] = None,
    days: int = DaysParam,
    db: Session = Depends(get_db),
    user: User = Depends(get_stats_user),
):
    return build_violations(db, get_parking_ids(user, parking_id, db), days)


@router.get("/export")
def export_csv(
    report: Literal["occupancy", "revenue", "violations"],
    parking_id: Optional[int] = None,
    days: int = Query(30, ge=1, le=90),
    db: Session = Depends(get_db),
    user: User = Depends(get_stats_user),
):
    """Выгрузка отчёта в CSV для Excel (ЛР № 2: «Владелец может выгрузить отчёт»)."""
    ids = get_parking_ids(user, parking_id, db)

    if report == "revenue":
        if user.role not in FINANCE_ROLES:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Недостаточно прав")
        stats = build_revenue(db, ids, days)
        header = ["Дата", "Оплат", "Поступления, ₽", "Возвраты, ₽", "Итого, ₽"]
        rows = [[r.day, r.payments, r.gross, r.refunds, r.net] for r in stats.days]

    elif report == "occupancy":
        stats = build_occupancy(db, ids, days)
        header = ["Дата", "Бронирований", "Часов стоянки", "Загруженность, %"]
        rows = [[r.day, r.bookings, r.occupied_hours, r.occupancy_percent] for r in stats.days]

    else:
        stats = build_violations(db, ids, days)
        header = ["Дата", "Нарушений"]
        rows = [[r.day, r.count] for r in stats.days]

    # Excel в русской локали: разделитель «;», BOM для кириллицы
    buffer = io.StringIO()
    writer = csv.writer(buffer, delimiter=";")
    writer.writerow(header)
    writer.writerows(rows)

    filename = f"{report}_{stats.period.date_from}_{stats.period.date_to}.csv"
    return Response(
        content=("\ufeff" + buffer.getvalue()).encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/city", response_model=CityStats)
def city_stats(
    days: int = DaysParam,
    db: Session = Depends(get_db),
    user: User = Depends(get_city_user),
):
    """Общая сводка по всем парковкам города, без финансов и персональных данных."""
    period, start = make_period(days)
    counts = spot_counts(db, None)

    bookings = db.query(func.count(Booking.id)).filter(Booking.created_at >= start).scalar()
    active = db.query(func.count(Booking.id)).filter(Booking.status.in_(ACTIVE_STATUSES)).scalar()
    violations_count = db.query(func.count(Violation.id)).filter(Violation.timestamp >= start).scalar()

    return CityStats(
        period=period,
        parkings=count_parkings(db, None),
        total_spots=sum(counts.values()),
        free_spots=counts["free"],
        booked_spots=counts["booked"],
        occupied_spots=counts["occupied"],
        inactive_spots=counts["inactive"],
        bookings=bookings,
        active_bookings=active,
        violations=violations_count,
    )
