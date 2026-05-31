from fastapi import APIRouter, Depends, HTTPException, status, Response, Request
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from jose import jwt, JWTError
from datetime import datetime, timedelta
from app.database import get_db
from app.models import User
from app.schemas import UserCreate, LoginRequest
import os

SECRET_KEY = os.getenv("SECRET_KEY", "supersecretkey123")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24

router = APIRouter(prefix="/auth", tags=["auth"])


def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str) -> dict:
    return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])


def get_current_user(request: Request, db: Session = Depends(get_db)):
    """Получение пользователя из cookie"""
    token = request.cookies.get("access_token")  # 👈 КЛЮЧЕВОЕ: читаем из cookie

    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")

    try:
        payload = decode_token(token)
        phone = payload.get("sub")
        if phone is None:
            raise HTTPException(status_code=401, detail="Invalid token")
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

    user = db.query(User).filter(User.phone == phone).first()
    if user is None:
        raise HTTPException(status_code=401, detail="User not found")
    return user


def get_current_admin(user: User = Depends(get_current_user)):
    if user.role != "admin":
        raise HTTPException(403, "Admin required")
    return user


def get_current_guard(user: User = Depends(get_current_user)):
    if user.role not in ["guard", "admin"]:
        raise HTTPException(403, "Guard or admin required")
    return user


def get_current_owner(user: User = Depends(get_current_user)):
    if user.role != "owner":
        raise HTTPException(403, "Owner required")
    return user


def get_current_city(user: User = Depends(get_current_user)):
    if user.role != "city":
        raise HTTPException(403, "City authority required")
    return user


@router.post("/register")
def register(user: UserCreate, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.phone == user.phone).first()
    if existing:
        raise HTTPException(400, "Phone already registered")

    db_user = User(
        phone=user.phone,
        hashed_password=user.password,
        role=user.role,
        consent_pd=user.consent_pd
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return {"msg": "User created"}


@router.post("/login")
def login(login: LoginRequest, response: Response, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.phone == login.phone).first()
    if not user or user.hashed_password != login.password:
        raise HTTPException(401, "Invalid credentials")

    token = create_access_token({
        "sub": user.phone,
        "role": user.role.value,
        "user_id": user.id
    })

    # 👇 Устанавливаем cookie
    response.set_cookie(
        key="access_token",
        value=token,
        httponly=True,  # Недоступно из JavaScript
        secure=False,  # Для localhost = False
        samesite="lax",  # Важно: 'lax' или 'strict'
        max_age=86400,  # 24 часа в секундах
        path="/",  # Доступно для всех путей
    )

    return {"role": user.role.value}


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    return {"msg": "Logged out"}


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    return {
        "id": current_user.id,
        "phone": current_user.phone,
        "role": current_user.role.value,
    }