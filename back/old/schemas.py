from pydantic import BaseModel
from datetime import datetime
from typing import Optional
from app.models import UserRole, ParkingSpotStatus

class UserBase(BaseModel):
    phone: str
    role: Optional[UserRole] = UserRole.driver
    consent_pd: bool = False
    first_name: Optional[str] = None  # 👈 Добавили
    last_name: Optional[str] = None

class UserListResponse(BaseModel):
    id: int
    phone: str
    email: Optional[str] = None
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    role: str
    created_at: Optional[str] = None

class UserCreate(UserBase):
    email: Optional[str] = None
    password: str


class UserUpdate(BaseModel):
    """Схема для обновления данных пользователя"""
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None


class UserResponse(BaseModel):
    id: int
    phone: str
    role: str
    created_at: datetime
    class Config: from_attributes = True

class Token(BaseModel):
    access_token: str
    token_type: str
    role: str

class LoginRequest(BaseModel):
    phone: str
    password: str

class ParkingSpotBase(BaseModel):
    lat: float
    lng: float
    width: float
    height: float
    price_per_hour: float = 100.0

class ParkingSpotCreate(ParkingSpotBase):
    pass

class ParkingSpotUpdate(BaseModel):
    status: Optional[ParkingSpotStatus] = None
    price_per_hour: Optional[float] = None
    inactive_reason: Optional[str] = None

class ParkingSpotResponse(ParkingSpotBase):
    id: int
    status: ParkingSpotStatus
    inactive_reason: Optional[str]
    last_updated: datetime
    class Config: from_attributes = True

class BookingCreate(BaseModel):
    spot_id: int
    vehicle_number: str

class BookingResponse(BaseModel):
    id: int
    spot_id: int
    user_id: int
    vehicle_number: str
    start_time: datetime
    status: str
    class Config: from_attributes = True

class ViolationResponse(BaseModel):
    id: int
    spot_id: int
    detected_plate: str
    booked_plate: Optional[str]
    photo_url: Optional[str]
    guard_action: Optional[str]
    timestamp: datetime
    resolved: bool
    class Config: from_attributes = True

class ViolationCreate(BaseModel):
    spot_id: int
    detected_plate: str
    booked_plate: Optional[str] = None