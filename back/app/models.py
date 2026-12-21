import enum

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import ENUM
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


# ============================================================
# Перечисления (совпадают с ENUM в init.sql)
# ============================================================

class UserRole(str, enum.Enum):
    driver = "driver"
    guard = "guard"
    admin = "admin"
    owner = "owner"
    city = "city"
    system_admin = "system_admin"


class SpotStatus(str, enum.Enum):
    free = "free"
    booked = "booked"
    occupied = "occupied"
    inactive = "inactive"


class BookingStatus(str, enum.Enum):
    pending_payment = "pending_payment"
    confirmed = "confirmed"
    parked = "parked"
    completed = "completed"
    cancelled = "cancelled"
    expired = "expired"


def pg_enum(enum_class, name):
    """ENUM, который уже создан в init.sql (повторно не создаём)."""
    return ENUM(
        enum_class,
        name=name,
        create_type=False,
        values_callable=lambda items: [item.value for item in items],
    )


# ============================================================
# Таблицы
# ============================================================

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True)
    first_name = Column(String(100), nullable=False)
    last_name = Column(String(100), nullable=False)
    phone = Column(String(20), unique=True, nullable=False)
    email = Column(String(100), unique=True)
    hashed_password = Column(String(255), nullable=False)
    role = Column(pg_enum(UserRole, "user_role"), nullable=False, default=UserRole.driver)
    vehicle_number = Column(String(20))
    balance = Column(Numeric(12, 2), default=0)
    is_blocked = Column(Boolean, default=False)
    consent_pd = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class Parking(Base):
    __tablename__ = "parkings"

    id = Column(Integer, primary_key=True)
    name = Column(String(200), nullable=False)
    address = Column(String(300), nullable=False)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    spots = relationship("ParkingSpot", back_populates="parking")


class ParkingEmployee(Base):
    __tablename__ = "parking_employees"

    id = Column(Integer, primary_key=True)
    parking_id = Column(Integer, ForeignKey("parkings.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class ParkingSpot(Base):
    __tablename__ = "parking_spots"

    id = Column(Integer, primary_key=True)
    parking_id = Column(Integer, ForeignKey("parkings.id"), nullable=False)
    spot_number = Column(String(20), nullable=False)
    zone = Column(String(20))
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    width = Column(Float, nullable=False)
    height = Column(Float, nullable=False)
    status = Column(pg_enum(SpotStatus, "parking_spot_status"), nullable=False, default=SpotStatus.free)
    price_per_hour = Column(Numeric(10, 2), nullable=False, default=100)
    inactive_reason = Column(String(200))
    last_updated = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    parking = relationship("Parking", back_populates="spots")


class Booking(Base):
    __tablename__ = "bookings"

    id = Column(Integer, primary_key=True)
    spot_id = Column(Integer, ForeignKey("parking_spots.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    vehicle_number = Column(String(20), nullable=False)

    # Запланированный период
    start_time = Column(DateTime(timezone=True), nullable=False)
    end_time = Column(DateTime(timezone=True), nullable=False)

    # Фактические въезд и выезд
    entered_at = Column(DateTime(timezone=True))
    exited_at = Column(DateTime(timezone=True))

    payment_expires_at = Column(DateTime(timezone=True))

    # Тариф фиксируется в момент бронирования
    price_per_hour = Column(Numeric(10, 2), nullable=False)
    total_amount = Column(Numeric(10, 2), nullable=False)

    status = Column(
        pg_enum(BookingStatus, "booking_status"),
        nullable=False,
        default=BookingStatus.pending_payment,
    )
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    spot = relationship("ParkingSpot")


class Transaction(Base):
    __tablename__ = "transactions"

    id = Column(Integer, primary_key=True)
    booking_id = Column(Integer, ForeignKey("bookings.id"), nullable=False)
    amount = Column(Numeric(10, 2), nullable=False)
    type = Column(String(20), nullable=False, default="payment")      # payment / refund
    status = Column(String(20), nullable=False, default="pending")    # pending / succeeded / failed
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class Violation(Base):
    __tablename__ = "violations"

    id = Column(Integer, primary_key=True)
    spot_id = Column(Integer, ForeignKey("parking_spots.id"), nullable=False)
    reporter_id = Column(Integer, ForeignKey("users.id"))
    admin_id = Column(Integer, ForeignKey("users.id"))
    detected_plate = Column(String(20))
    booked_plate = Column(String(20))
    description = Column(Text)
    photo_url = Column(String(500))
    guard_action = Column(String(100))
    resolved = Column(Boolean, nullable=False, default=False)
    timestamp = Column(DateTime(timezone=True), server_default=func.now())


class RecognitionTask(Base):
    """Задача распознавания номера по фото (ЛР № 5)."""
    __tablename__ = "recognition_tasks"

    id = Column(Integer, primary_key=True)
    spot_id = Column(Integer, ForeignKey("parking_spots.id"), nullable=False)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    photo_path = Column(String(500), nullable=False)
    status = Column(String(20), nullable=False, default="pending")   # pending / done / failed
    plate = Column(String(20))
    confidence = Column(Numeric(4, 3))
    raw_text = Column(Text)
    error = Column(Text)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    completed_at = Column(DateTime(timezone=True))
