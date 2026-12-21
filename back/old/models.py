from sqlalchemy import Column, Integer, String, Boolean, DateTime, Float, ForeignKey, Text, Enum as SQLEnum
from sqlalchemy.sql import func
from app.database import Base
import enum

class UserRole(str, enum.Enum):
    driver = "driver"
    guard = "guard"
    admin = "admin"
    owner = "owner"
    city = "city"

class ParkingSpotStatus(str, enum.Enum):
    free = "free"
    booked = "booked"
    occupied = "occupied"
    inactive = "inactive"

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    phone = Column(String(20), unique=True, nullable=False, index=True)
    email = Column(String(100), unique=True, nullable=True)
    hashed_password = Column(String(200), nullable=False)
    role = Column(SQLEnum(UserRole), default=UserRole.driver)
    consent_pd = Column(Boolean, default=False)
    created_at = Column(DateTime, server_default=func.now())
    first_name = Column(String(50), nullable=True)
    last_name = Column(String(50), nullable=True)

class ParkingSpot(Base):
    __tablename__ = "parking_spots"
    id = Column(Integer, primary_key=True, index=True)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    width = Column(Float, nullable=False)
    height = Column(Float, nullable=False)
    status = Column(SQLEnum(ParkingSpotStatus), default=ParkingSpotStatus.free)
    price_per_hour = Column(Float, default=100.0)
    inactive_reason = Column(String(200), nullable=True)
    last_updated = Column(DateTime, server_default=func.now(), onupdate=func.now())

class Booking(Base):
    __tablename__ = "bookings"
    id = Column(Integer, primary_key=True, index=True)
    spot_id = Column(Integer, ForeignKey("parking_spots.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    vehicle_number = Column(String(20), nullable=False)
    start_time = Column(DateTime, nullable=False, server_default=func.now())
    end_time = Column(DateTime, nullable=True)
    status = Column(String(20), default="active")  # active, completed, expired
    created_at = Column(DateTime, server_default=func.now())

class Violation(Base):
    __tablename__ = "violations"
    id = Column(Integer, primary_key=True, index=True)
    spot_id = Column(Integer, ForeignKey("parking_spots.id"), nullable=False)
    detected_plate = Column(String(20), nullable=True)
    booked_plate = Column(String(20), nullable=True)
    photo_url = Column(String(500), nullable=True)
    guard_action = Column(String(20), nullable=True)
    timestamp = Column(DateTime, server_default=func.now())
    resolved = Column(Boolean, default=False)