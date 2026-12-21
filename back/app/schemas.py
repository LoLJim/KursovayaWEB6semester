import math
from datetime import datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, computed_field, field_validator

from app.auth import normalize_phone
from app.models import SpotStatus, UserRole

# Длина одного градуса широты в метрах (приблизительно)
METERS_PER_DEGREE = 111_320


# ============================================================
# Парковки
# ============================================================

class ParkingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    address: str
    owner_id: int
    lat: float
    lng: float
    is_active: bool

    # Количество мест по статусам
    total_spots: int = 0
    free_spots: int = 0
    booked_spots: int = 0
    occupied_spots: int = 0
    inactive_spots: int = 0


class ParkingCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    address: str = Field(min_length=1, max_length=300)
    owner_id: int
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)

    @field_validator("name", "address")
    @classmethod
    def strip_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Поле не может быть пустым")
        return value


class ParkingUpdate(BaseModel):
    """Передаются только изменяемые поля."""
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    address: Optional[str] = Field(default=None, min_length=1, max_length=300)
    owner_id: Optional[int] = None
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)


# ============================================================
# Парковочные места
# ============================================================

class SpotResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    parking_id: int
    spot_number: str
    zone: Optional[str]
    lat: float
    lng: float
    width: float
    height: float
    status: SpotStatus
    price_per_hour: float
    inactive_reason: Optional[str]
    last_updated: Optional[datetime]

    @computed_field
    @property
    def bounds(self) -> list[list[float]]:
        """
        Углы прямоугольника места для карты:
        [[юго-западный угол], [северо-восточный угол]].
        width — вдоль долготы, height — вдоль широты.
        """
        half_lat = (self.height / 2) / METERS_PER_DEGREE
        half_lng = (self.width / 2) / (METERS_PER_DEGREE * math.cos(math.radians(self.lat)))

        return [
            [round(self.lat - half_lat, 7), round(self.lng - half_lng, 7)],
            [round(self.lat + half_lat, 7), round(self.lng + half_lng, 7)],
        ]


def normalize_spot_number(value: str) -> str:
    """« a-01 » -> «A-01»"""
    value = value.strip().upper()
    if not value:
        raise ValueError("Номер места не может быть пустым")
    return value


class SpotCreate(BaseModel):
    parking_id: int
    spot_number: str = Field(min_length=1, max_length=20)
    zone: Optional[str] = Field(default=None, max_length=20)
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    width: float = Field(gt=0, le=20)
    height: float = Field(gt=0, le=20)
    price_per_hour: Decimal = Field(default=Decimal("100"), ge=0, le=100000, decimal_places=2)

    @field_validator("spot_number")
    @classmethod
    def check_number(cls, value: str) -> str:
        return normalize_spot_number(value)


class SpotUpdate(BaseModel):
    """Изменение данных места. Передаются только изменяемые поля."""
    spot_number: Optional[str] = Field(default=None, min_length=1, max_length=20)
    zone: Optional[str] = Field(default=None, max_length=20)
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)
    width: Optional[float] = Field(default=None, gt=0, le=20)
    height: Optional[float] = Field(default=None, gt=0, le=20)
    price_per_hour: Optional[Decimal] = Field(default=None, ge=0, le=100000, decimal_places=2)

    @field_validator("spot_number")
    @classmethod
    def check_number(cls, value: Optional[str]) -> Optional[str]:
        return normalize_spot_number(value) if value is not None else None


class SpotStatusUpdate(BaseModel):
    """Администратор может только отключить (inactive) или включить (free) место."""
    status: SpotStatus
    inactive_reason: Optional[str] = Field(default=None, max_length=200)


# ============================================================
# Системный администратор: пользователи
# ============================================================

class UserCreate(BaseModel):
    """Создание сотрудника или пользователя системным администратором."""
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    phone: str
    email: Optional[EmailStr] = None
    password: str = Field(min_length=8)
    role: UserRole

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str) -> str:
        return normalize_phone(value)

    @field_validator("first_name", "last_name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Поле не может быть пустым")
        return value

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str) -> str:
        # bcrypt учитывает только первые 72 байта пароля
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Пароль слишком длинный")
        return value


class RoleUpdate(BaseModel):
    role: UserRole


class BlockUpdate(BaseModel):
    is_blocked: bool


# ============================================================
# Системный администратор: сотрудники парковок
# ============================================================

class EmployeeAssign(BaseModel):
    user_id: int


class EmployeeResponse(BaseModel):
    user_id: int
    parking_id: int
    first_name: str
    last_name: str
    phone: str
    role: UserRole
    assigned_at: Optional[datetime]


# ============================================================
# Бронирование
# ============================================================

import re as _re

from app.models import BookingStatus

PLATE_REGEX = _re.compile(r"^[АВЕКМНОРСТУХ]\d{3}[АВЕКМНОРСТУХ]{2}\d{2,3}$")


class BookingCreate(BaseModel):
    spot_id: int
    # Время с часовым поясом, например 2026-12-21T15:00:00Z
    start_time: datetime
    duration_minutes: int = Field(ge=30, le=24 * 60)
    # Если не указан — берётся номер из профиля
    vehicle_number: Optional[str] = Field(default=None, max_length=20)

    @field_validator("start_time")
    @classmethod
    def check_timezone(cls, value: datetime) -> datetime:
        if value.tzinfo is None:
            raise ValueError("Укажите время с часовым поясом, например 2026-12-21T15:00:00Z")
        return value

    @field_validator("vehicle_number")
    @classmethod
    def check_plate(cls, value: Optional[str]) -> Optional[str]:
        if value is None or not value.strip():
            return None
        value = value.replace(" ", "").upper()
        if not PLATE_REGEX.fullmatch(value):
            raise ValueError("Номер автомобиля в формате А123ВС44")
        return value


class BookingResponse(BaseModel):
    id: int
    user_id: int
    spot_id: int
    spot_number: str
    parking_id: int
    parking_name: str
    vehicle_number: str
    start_time: datetime
    end_time: datetime
    entered_at: Optional[datetime]
    exited_at: Optional[datetime]
    payment_expires_at: Optional[datetime]
    price_per_hour: float
    total_amount: float
    status: BookingStatus
    created_at: Optional[datetime]


class CancelResponse(BaseModel):
    booking: BookingResponse
    refunded_amount: float
    message: str


class BusyInterval(BaseModel):
    start_time: datetime
    end_time: datetime


# ============================================================
# Нарушения
# ============================================================

import enum as _enum

# Латинские буквы, похожие на русские (часто вводят по ошибке
# или возвращает распознавание номеров)
LATIN_TO_CYRILLIC = str.maketrans("ABEKMHOPCTYX", "АВЕКМНОРСТУХ")


def normalize_plate(value: Optional[str]) -> Optional[str]:
    """«a 123 bc 44» -> «А123ВС44». None — номер не указан."""
    if value is None or not value.strip():
        return None
    value = value.replace(" ", "").upper().translate(LATIN_TO_CYRILLIC)
    if not PLATE_REGEX.fullmatch(value):
        raise ValueError("Номер автомобиля в формате А123ВС44")
    return value


class ViolationAction(str, _enum.Enum):
    warning = "warning"          # Предупредить водителя
    block_spot = "block_spot"    # Заблокировать место
    tow_truck = "tow_truck"      # Вызвать эвакуатор
    rejected = "rejected"        # Нарушение не подтвердилось


class ViolationReport(BaseModel):
    """Сообщение водителя о нарушении."""
    spot_id: int
    description: str = Field(min_length=5, max_length=1000)
    detected_plate: Optional[str] = None

    @field_validator("description")
    @classmethod
    def strip_description(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 5:
            raise ValueError("Опишите нарушение подробнее")
        return value

    @field_validator("detected_plate")
    @classmethod
    def check_plate(cls, value: Optional[str]) -> Optional[str]:
        return normalize_plate(value)


class ViolationCreate(BaseModel):
    """Нарушение, зафиксированное сотрудником."""
    spot_id: int
    detected_plate: str
    description: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("detected_plate")
    @classmethod
    def check_plate(cls, value: str) -> str:
        plate = normalize_plate(value)
        if plate is None:
            raise ValueError("Укажите номер автомобиля")
        return plate


class ViolationResolve(BaseModel):
    action: ViolationAction
    comment: Optional[str] = Field(default=None, max_length=500)


class ViolationResponse(BaseModel):
    id: int
    spot_id: int
    spot_number: str
    parking_id: int
    reporter_id: Optional[int]
    admin_id: Optional[int]
    detected_plate: Optional[str]
    booked_plate: Optional[str]
    description: Optional[str]
    photo_url: Optional[str]
    guard_action: Optional[str]
    resolved: bool
    timestamp: Optional[datetime]


class VehicleCheck(BaseModel):
    """Номер автомобиля, который сотрудник видит на месте."""
    detected_plate: str
    # Задача распознавания — её фото прикрепляется к нарушению
    recognition_id: Optional[int] = None

    @field_validator("detected_plate")
    @classmethod
    def check_plate(cls, value: str) -> str:
        plate = normalize_plate(value)
        if plate is None:
            raise ValueError("Укажите номер автомобиля")
        return plate



class VehicleCheckResponse(BaseModel):
    result: str                      # match — всё в порядке, violation — нарушение
    message: str
    booking: Optional[BookingResponse] = None
    violation: Optional[ViolationResponse] = None
    


# ============================================================
# Статистика
# ============================================================

from datetime import date


class StatsPeriod(BaseModel):
    date_from: date
    date_to: date
    days: int


class SummaryStats(BaseModel):
    period: StatsPeriod
    parkings: int
    total_spots: int
    free_spots: int
    booked_spots: int
    occupied_spots: int
    inactive_spots: int
    bookings: int
    completed_bookings: int
    cancelled_bookings: int
    expired_bookings: int
    net_revenue: Optional[float]     # None — нет доступа к финансам
    open_violations: int


class OccupancyDay(BaseModel):
    day: date
    bookings: int
    occupied_hours: float
    occupancy_percent: float


class OccupancyHour(BaseModel):
    hour: int
    average_occupied_spots: float
    occupancy_percent: float


class OccupancyStats(BaseModel):
    period: StatsPeriod
    active_spots: int
    days: list[OccupancyDay]
    hours: list[OccupancyHour]
    peak_hour: Optional[int]


class RevenueDay(BaseModel):
    day: date
    payments: int
    gross: float
    refunds: float
    net: float


class RevenueStats(BaseModel):
    period: StatsPeriod
    payments_count: int
    gross: float
    refunds: float
    net: float
    average_check: float
    revenue_per_spot: float
    commission_percent: float
    commission: float
    owner_income: float
    days: list[RevenueDay]


class ViolationDay(BaseModel):
    day: date
    count: int


class ViolationSpotStats(BaseModel):
    spot_id: int
    spot_number: str
    count: int


class ViolationStats(BaseModel):
    period: StatsPeriod
    total: int
    open: int
    resolved: int
    by_action: dict[str, int]
    top_spots: list[ViolationSpotStats]
    days: list[ViolationDay]


class CityStats(BaseModel):
    period: StatsPeriod
    parkings: int
    total_spots: int
    free_spots: int
    booked_spots: int
    occupied_spots: int
    inactive_spots: int
    bookings: int
    active_bookings: int
    violations: int


# ============================================================
# Распознавание номеров
# ============================================================

class RecognitionResponse(BaseModel):
    id: int
    spot_id: int
    status: str
    plate: Optional[str]
    confidence: Optional[float]
    raw_text: Optional[str]
    error: Optional[str]
    photo_url: str
    created_at: Optional[datetime]
    completed_at: Optional[datetime]
