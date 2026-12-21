"""
Авторизация пользователей Smart Parking.

Содержит:
  - хеширование и проверку паролей (bcrypt);
  - создание JWT и хранение его в httpOnly-cookie;
  - схемы запросов и ответов авторизации;
  - зависимости FastAPI для проверки пользователя и ролей;
  - эндпоинты /api/auth/*.
"""

import os
import re
from datetime import datetime, timedelta, timezone
from typing import Optional

import bcrypt
import jwt
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User, UserRole


# ============================================================
# Настройки
# ============================================================

SECRET_KEY = os.getenv("SECRET_KEY")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440"))

# Для HTTPS установить COOKIE_SECURE=true
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() == "true"
COOKIE_NAME = "access_token"

if not SECRET_KEY:
    raise RuntimeError("Не задана переменная окружения SECRET_KEY")


# ============================================================
# Пароли
# ============================================================

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, hashed_password: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), hashed_password.encode("utf-8"))
    except ValueError:
        # Некорректный формат хеша в БД
        return False


# Хеш для проверки несуществующего пользователя: время ответа при входе
# одинаковое, и по нему нельзя узнать, зарегистрирован ли телефон
_DUMMY_HASH = hash_password("dummy-password-for-timing")


# ============================================================
# JWT и cookie
# ============================================================

def create_access_token(user: User) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {
        "sub": str(user.id),
        "role": user.role.value,
        "exp": expire,
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def set_auth_cookie(response: Response, user: User) -> None:
    response.set_cookie(
        key=COOKIE_NAME,
        value=create_access_token(user),
        httponly=True,          # недоступна из JavaScript
        secure=COOKIE_SECURE,   # только HTTPS, если включено
        samesite="lax",
        max_age=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
    )


def clear_auth_cookie(response: Response) -> None:
    response.delete_cookie(COOKIE_NAME, path="/")


# ============================================================
# Вспомогательные функции проверки данных
# ============================================================

def normalize_phone(value: str) -> str:
    """Приводит телефон к формату +79123456789."""
    phone = re.sub(r"[\s\-()]", "", value)

    # 89123456789 -> +79123456789
    if phone.startswith("8") and len(phone) == 11:
        phone = "+7" + phone[1:]

    if not re.fullmatch(r"\+\d{10,15}", phone):
        raise ValueError("Телефон должен быть в формате +79123456789")

    return phone


def normalize_vehicle(value: Optional[str]) -> Optional[str]:
    """«а 123 вс 44» -> «А123ВС44»"""
    if value is None:
        return None
    value = value.replace(" ", "").upper()
    return value or None


# ============================================================
# Схемы запросов и ответов
# ============================================================

class RegisterRequest(BaseModel):
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    phone: str
    email: Optional[EmailStr] = None
    password: str = Field(min_length=8)
    password_confirm: str
    vehicle_number: Optional[str] = Field(default=None, max_length=20)
    consent_pd: bool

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

    @field_validator("vehicle_number")
    @classmethod
    def check_vehicle(cls, value: Optional[str]) -> Optional[str]:
        return normalize_vehicle(value)

    @model_validator(mode="after")
    def check_form(self):
        if self.password != self.password_confirm:
            raise ValueError("Пароли не совпадают")
        if not self.consent_pd:
            raise ValueError("Необходимо согласие на обработку персональных данных")
        return self


class LoginRequest(BaseModel):
    phone: str
    password: str = Field(min_length=1, max_length=128)

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str) -> str:
        return normalize_phone(value)


class AuthResponse(BaseModel):
    """Токен передаётся в cookie, в теле ответа только роль."""
    role: UserRole
    user_id: int


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    first_name: str
    last_name: str
    phone: str
    email: Optional[str]
    role: UserRole
    vehicle_number: Optional[str]
    is_blocked: bool
    created_at: datetime


class ProfileUpdate(BaseModel):
    """
    Телефон не меняется: это логин, по ЛР № 2 его смена
    требует подтверждения по SMS.
    """
    first_name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    last_name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    # Пустая строка — удалить email
    email: Optional[str] = Field(default=None, max_length=100)
    vehicle_number: Optional[str] = Field(default=None, max_length=20)

    @field_validator("email")
    @classmethod
    def check_email(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        value = value.strip().lower()
        if value and not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
            raise ValueError("Некорректный email")
        return value

    @field_validator("vehicle_number")
    @classmethod
    def check_vehicle(cls, value: Optional[str]) -> Optional[str]:
        # Пустая строка — удалить номер автомобиля
        if value is None:
            return None
        return normalize_vehicle(value) or ""


class AvailabilityResponse(BaseModel):
    exists: bool


# ============================================================
# Зависимости FastAPI
# ============================================================

def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    """Пользователь по JWT из cookie."""
    unauthorized = HTTPException(status.HTTP_401_UNAUTHORIZED, "Требуется авторизация")

    token = request.cookies.get(COOKIE_NAME)
    if not token:
        raise unauthorized

    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise unauthorized

    user = db.get(User, user_id)
    if user is None:
        raise unauthorized

    if user.is_blocked:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Учётная запись заблокирована")

    return user


def require_roles(*roles: UserRole):
    """Пример: Depends(require_roles(UserRole.admin, UserRole.owner))"""

    def checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Недостаточно прав")
        return user

    return checker


# Готовые проверки ролей для роутеров
get_current_driver = require_roles(UserRole.driver)
get_current_guard = require_roles(UserRole.guard, UserRole.admin)
get_current_admin = require_roles(UserRole.admin)
get_current_owner = require_roles(UserRole.owner)
get_current_system_admin = require_roles(UserRole.system_admin)


# ============================================================
# Эндпоинты /api/auth/*
# ============================================================

router = APIRouter(prefix="/auth", tags=["Авторизация"])


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(data: RegisterRequest, response: Response, db: Session = Depends(get_db)):
    """Регистрация водителя. Роль из запроса не принимается."""
    if db.query(User).filter(User.phone == data.phone).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Этот номер телефона уже зарегистрирован")

    email = data.email.lower() if data.email else None

    if email and db.query(User).filter(User.email == email).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Этот email уже зарегистрирован")

    user = User(
        first_name=data.first_name,
        last_name=data.last_name,
        phone=data.phone,
        email=email,
        hashed_password=hash_password(data.password),
        role=UserRole.driver,
        vehicle_number=data.vehicle_number,
        consent_pd=True,
    )
    db.add(user)

    try:
        db.commit()
    except IntegrityError:
        # Одновременная регистрация с теми же данными
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Телефон или email уже зарегистрирован")

    db.refresh(user)
    set_auth_cookie(response, user)
    return AuthResponse(role=user.role, user_id=user.id)


@router.post("/login", response_model=AuthResponse)
def login(data: LoginRequest, response: Response, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.phone == data.phone).first()

    if user is None:
        verify_password(data.password, _DUMMY_HASH)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Неверный телефон или пароль")

    if not verify_password(data.password, user.hashed_password):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Неверный телефон или пароль")

    if user.is_blocked:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Учётная запись заблокирована")

    set_auth_cookie(response, user)
    return AuthResponse(role=user.role, user_id=user.id)


@router.post("/logout")
def logout(response: Response):
    clear_auth_cookie(response)
    return {"message": "Выход выполнен"}


@router.get("/me", response_model=UserResponse)
def me(user: User = Depends(get_current_user)):
    """Текущий пользователь. Frontend проверяет по нему, жива ли сессия."""
    return user


@router.get("/profile", response_model=UserResponse)
def get_profile(user: User = Depends(get_current_user)):
    return user


@router.put("/profile", response_model=UserResponse)
def update_profile(
    data: ProfileUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if data.first_name is not None:
        user.first_name = data.first_name.strip()

    if data.last_name is not None:
        user.last_name = data.last_name.strip()

    if data.email is not None:
        if data.email == "":
            user.email = None
        else:
            taken = (
                db.query(User)
                .filter(User.email == data.email, User.id != user.id)
                .first()
            )
            if taken:
                raise HTTPException(status.HTTP_409_CONFLICT, "Этот email уже используется")
            user.email = data.email

    if data.vehicle_number is not None:
        user.vehicle_number = data.vehicle_number or None

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Этот email уже используется")

    db.refresh(user)
    return user


# Проверки для формы регистрации (подсветка «уже занято» при вводе)

@router.get("/check-phone", response_model=AvailabilityResponse)
def check_phone(phone: str, db: Session = Depends(get_db)):
    try:
        phone = normalize_phone(phone)
    except ValueError:
        return AvailabilityResponse(exists=False)

    exists = db.query(User.id).filter(User.phone == phone).first() is not None
    return AvailabilityResponse(exists=exists)


@router.get("/check-email", response_model=AvailabilityResponse)
def check_email(email: str, db: Session = Depends(get_db)):
    exists = db.query(User.id).filter(User.email == email.strip().lower()).first() is not None
    return AvailabilityResponse(exists=exists)
