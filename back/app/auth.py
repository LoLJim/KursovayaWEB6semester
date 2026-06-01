from fastapi import APIRouter, Depends, HTTPException, status, Response, Request
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from jose import jwt, JWTError
from datetime import datetime, timedelta
from passlib.context import CryptContext
from app.database import get_db
from app.models import User
from app.schemas import UserCreate, LoginRequest, UserUpdate
import os

SECRET_KEY = os.getenv("SECRET_KEY", "supersecretkey123")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24

# Настройка хэширования паролей
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

router = APIRouter(prefix="/auth", tags=["auth"])


# ========== ФУНКЦИИ ХЭШИРОВАНИЯ ==========

def hash_password(password: str) -> str:
    """Хэширует пароль"""
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Проверяет пароль"""
    return pwd_context.verify(plain_password, hashed_password)


# ========== JWT ФУНКЦИИ ==========

def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str) -> dict:
    return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])


def get_current_user(request: Request, db: Session = Depends(get_db)):
    """Получение пользователя из cookie"""
    token = request.cookies.get("access_token")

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


# ========== ЭНДПОИНТЫ ==========

@router.post("/register")
def register(user: UserCreate, response: Response, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.phone == user.phone).first()
    if existing:
        raise HTTPException(400, "Phone already registered")

    # Проверка email
    if user.email:
        existing_email = db.query(User).filter(User.email == user.email).first()
        if existing_email:
            raise HTTPException(400, "Email already registered")

    # Хэшируем пароль
    hashed = hash_password(user.password)

    db_user = User(
        phone=user.phone,
        email=user.email,  # 👈 Убедитесь, что поле есть
        hashed_password=hashed,
        role=user.role,
        consent_pd=user.consent_pd
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)

    # 👇 СОЗДАЁМ ТОКЕН И УСТАНАВЛИВАЕМ COOKIE
    token = create_access_token({
        "sub": db_user.phone,
        "role": db_user.role.value,
        "user_id": db_user.id
    })

    response.set_cookie(
        key="access_token",
        value=token,
        httponly=True,
        secure=False,
        samesite="lax",
        max_age=86400,
        path="/",
    )

    return {"role": db_user.role.value}  # ← Возвращаем только роль

@router.post("/login")
def login(login: LoginRequest, response: Response, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.phone == login.phone).first()

    # Проверяем пароль через bcrypt
    if not user or not verify_password(login.password, user.hashed_password):
        raise HTTPException(401, "Invalid credentials")

    token = create_access_token({
        "sub": user.phone,
        "role": user.role.value,
        "user_id": user.id
    })

    # Устанавливаем cookie
    response.set_cookie(
        key="access_token",
        value=token,
        httponly=True,
        secure=False,  # Для localhost = False, для продакшена True
        samesite="lax",
        max_age=86400,  # 24 часа
        path="/",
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


# ========== ДОПОЛНИТЕЛЬНЫЕ ЭНДПОИНТЫ ==========

@router.get("/check-login")
def check_login(login: str, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.phone == login).first()
    return {"exists": user is not None}


@router.get("/check-email")
def check_email(email: str, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == email).first()
    return {"exists": user is not None}


# Добавьте эти эндпоинты в конец файла auth.py

@router.get("/profile")
def get_profile(current_user: User = Depends(get_current_user)):
    """Получение профиля текущего пользователя"""
    return {
        "id": current_user.id,
        "phone": current_user.phone,
        "email": current_user.email,
        "first_name": current_user.first_name,
        "last_name": current_user.last_name,
        "role": current_user.role.value,
        "created_at": current_user.created_at.isoformat() if current_user.created_at else None,
    }


@router.put("/profile")
def update_profile(
        profile_data: UserUpdate,
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db)
):
    """Обновление профиля пользователя"""

    # Обновляем только переданные поля
    if profile_data.first_name is not None:
        current_user.first_name = profile_data.first_name
    if profile_data.last_name is not None:
        current_user.last_name = profile_data.last_name
    if profile_data.phone is not None:
        # Проверяем, что телефон не занят другим пользователем
        existing = db.query(User).filter(
            User.phone == profile_data.phone,
            User.id != current_user.id
        ).first()
        if existing:
            raise HTTPException(400, "Логин уже используется другим пользователем")
        current_user.phone = profile_data.phone
    if profile_data.email is not None:
        # Проверяем, что email не занят другим пользователем
        if profile_data.email:
            existing = db.query(User).filter(
                User.email == profile_data.email,
                User.id != current_user.id
            ).first()
            if existing:
                raise HTTPException(400, "Email уже используется другим пользователем")
        current_user.email = profile_data.email

    db.commit()
    db.refresh(current_user)

    return {
        "id": current_user.id,
        "phone": current_user.phone,
        "email": current_user.email,
        "first_name": current_user.first_name,
        "last_name": current_user.last_name,
        "role": current_user.role.value,
        "created_at": current_user.created_at.isoformat() if current_user.created_at else None,
    }


@router.get("/admin/users")
def get_all_users(
        current_user: User = Depends(get_current_admin),
        db: Session = Depends(get_db)
):
    """Получение списка всех пользователей (только для админа)"""
    users = db.query(User).all()
    return [
        {
            "id": u.id,
            "phone": u.phone,
            "email": u.email,
            "first_name": u.first_name,
            "last_name": u.last_name,
            "role": u.role.value,
            "created_at": u.created_at.isoformat() if u.created_at else None,
        }
        for u in users
    ]


@router.put("/admin/users/{user_id}/role")
def change_user_role(
        user_id: int,
        role: str,
        current_user: User = Depends(get_current_admin),
        db: Session = Depends(get_db)
):
    """Смена роли пользователя (только для админа)"""

    # Нельзя менять роль самому себе
    if user_id == current_user.id:
        raise HTTPException(400, "Нельзя изменить роль самого себя")

    # Находим пользователя
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(404, "Пользователь не найден")

    # Нельзя менять роль другого администратора
    if user.role == UserRole.admin:
        raise HTTPException(400, "Нельзя изменять роль другого администратора")

    # Проверяем, что роль существует
    try:
        new_role = UserRole(role)
    except ValueError:
        raise HTTPException(400, f"Неверная роль. Доступные роли: driver, guard, admin, owner, city")

    user.role = new_role
    db.commit()

    return {
        "id": user.id,
        "phone": user.phone,
        "role": user.role.value,
        "message": f"Роль пользователя изменена на {role}"
    }


@router.delete("/admin/users/{user_id}")
def delete_user(
        user_id: int,
        current_user: User = Depends(get_current_admin),
        db: Session = Depends(get_db)
):
    """Удаление пользователя (только для админа)"""

    # Нельзя удалить самого себя
    if user_id == current_user.id:
        raise HTTPException(400, "Нельзя удалить самого себя")

    # Находим пользователя
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(404, "Пользователь не найден")

    # Нельзя удалять другого администратора
    if user.role == UserRole.admin:
        raise HTTPException(400, "Нельзя удалять другого администратора")

    db.delete(user)
    db.commit()

    return {"message": f"Пользователь {user.phone} успешно удалён"}