from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from jose import jwt, JWTError
from datetime import datetime, timedelta
from app.database import get_db
from app.models import User
from app.schemas import UserCreate, LoginRequest, Token
import os

SECRET_KEY = os.getenv("SECRET_KEY", "change_me_in_production")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)

router = APIRouter(prefix="/auth", tags=["auth"])


def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str):
    return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    credentials_exception = HTTPException(status_code=401, detail="Invalid credentials")
    if not token:
        raise credentials_exception
    try:
        payload = decode_token(token)
        phone: str = payload.get("sub")
        if phone is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception
    user = db.query(User).filter(User.phone == phone).first()
    if user is None:
        raise credentials_exception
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


@router.post("/register", response_model=Token)
def register(user: UserCreate, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.phone == user.phone).first()
    if existing:
        raise HTTPException(400, "Phone already registered")

    # Без хэширования - сохраняем пароль как есть
    db_user = User(
        phone=user.phone,
        hashed_password=user.password,  # <-- сохраняем plain password
        role=user.role,
        consent_pd=user.consent_pd
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)

    token = create_access_token({"sub": db_user.phone, "role": db_user.role.value, "user_id": db_user.id})
    return Token(access_token=token, token_type="bearer", role=db_user.role.value)


@router.post("/login", response_model=Token)
def login(login: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.phone == login.phone).first()
    if not user:
        raise HTTPException(401, "Invalid phone or password")

    # Прямое сравнение паролей (без хэширования)
    if user.hashed_password != login.password:
        raise HTTPException(401, "Invalid phone or password")

    token = create_access_token({"sub": user.phone, "role": user.role.value, "user_id": user.id})
    return Token(access_token=token, token_type="bearer", role=user.role.value)

@router.get("/check-login")
def check_login(login: str, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.phone == login).first()
    return {"exists": user is not None}

@router.get("/check-email")
def check_email(email: str, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == email).first()
    return {"exists": user is not None}