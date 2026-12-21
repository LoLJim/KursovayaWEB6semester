from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth import UserResponse, get_current_system_admin, hash_password
from app.database import get_db
from app.models import Booking, Parking, ParkingEmployee, ParkingSpot, User, UserRole
from app.routers.admin import ACTIVE_BOOKING_STATUSES
from app.routers.parkings import count_spots, to_parking_response
from app.schemas import (
    BlockUpdate,
    EmployeeAssign,
    EmployeeResponse,
    ParkingCreate,
    ParkingResponse,
    ParkingUpdate,
    RoleUpdate,
    UserCreate,
)

router = APIRouter(prefix="/system", tags=["Системный администратор"])

# Роли, которые назначаются на конкретную парковку
PARKING_STAFF_ROLES = (UserRole.admin, UserRole.guard)


# ============================================================
# Вспомогательные функции
# ============================================================

def get_user_or_404(user_id: int, db: Session) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Пользователь не найден")
    return user


def get_parking_or_404(parking_id: int, db: Session) -> Parking:
    parking = db.get(Parking, parking_id)
    if parking is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Парковка не найдена")
    return parking


def check_owner(owner_id: int, db: Session) -> None:
    owner = db.get(User, owner_id)
    if owner is None or owner.role != UserRole.owner:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Владельцем может быть только пользователь с ролью «Владелец»")
    if owner.is_blocked:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Владелец заблокирован")


def user_has_active_bookings(user_id: int, db: Session) -> bool:
    return (
        db.query(Booking.id)
        .filter(Booking.user_id == user_id, Booking.status.in_(ACTIVE_BOOKING_STATUSES))
        .first()
        is not None
    )


def parking_has_active_bookings(parking_id: int, db: Session) -> bool:
    return (
        db.query(Booking.id)
        .join(ParkingSpot, Booking.spot_id == ParkingSpot.id)
        .filter(ParkingSpot.parking_id == parking_id, Booking.status.in_(ACTIVE_BOOKING_STATUSES))
        .first()
        is not None
    )


def employee_response(employee: ParkingEmployee, user: User) -> EmployeeResponse:
    return EmployeeResponse(
        user_id=user.id,
        parking_id=employee.parking_id,
        first_name=user.first_name,
        last_name=user.last_name,
        phone=user.phone,
        role=user.role,
        assigned_at=employee.created_at,
    )


# ============================================================
# Пользователи
# ============================================================

@router.get("/users", response_model=list[UserResponse])
def list_users(
    role: Optional[UserRole] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_system_admin),
):
    """Все пользователи. ?role=admin — по роли, ?search=Иван — по имени или телефону."""
    query = db.query(User)

    if role is not None:
        query = query.filter(User.role == role)

    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                User.phone.ilike(pattern),
                User.first_name.ilike(pattern),
                User.last_name.ilike(pattern),
            )
        )

    return query.order_by(User.id).all()


@router.post("/users", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def create_user(
    data: UserCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_system_admin),
):
    """Создание сотрудника (администратора, охранника, владельца)."""
    if db.query(User.id).filter(User.phone == data.phone).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Этот номер телефона уже зарегистрирован")

    email = data.email.lower() if data.email else None
    if email and db.query(User.id).filter(User.email == email).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Этот email уже зарегистрирован")

    user = User(
        first_name=data.first_name,
        last_name=data.last_name,
        phone=data.phone,
        email=email,
        hashed_password=hash_password(data.password),
        role=data.role,
        consent_pd=True,
    )
    db.add(user)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Телефон или email уже зарегистрирован")

    db.refresh(user)
    return user


@router.put("/users/{user_id}/role", response_model=UserResponse)
def change_role(
    user_id: int,
    data: RoleUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_system_admin),
):
    """
    Смена роли. Новая роль действует сразу:
    при каждом запросе роль берётся из БД, а не из токена.
    """
    if user_id == admin.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Нельзя изменить свою роль")

    user = get_user_or_404(user_id, db)

    if data.role == user.role:
        return user

    # Владелец с парковками: сначала передать парковки другому владельцу
    if user.role == UserRole.owner and db.query(Parking.id).filter(Parking.owner_id == user.id).first():
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "У владельца есть парковки. Сначала назначьте им другого владельца",
        )

    # ЛР № 2: у пользователя с активными бронями роль не меняем
    if user_has_active_bookings(user.id, db):
        raise HTTPException(status.HTTP_409_CONFLICT, "У пользователя есть активные бронирования")

    # Если роль больше не «администратор»/«охранник» — снимаем с парковки
    if data.role not in PARKING_STAFF_ROLES:
        db.query(ParkingEmployee).filter(ParkingEmployee.user_id == user.id).delete()

    user.role = data.role
    db.commit()
    db.refresh(user)
    return user


@router.put("/users/{user_id}/block", response_model=UserResponse)
def block_user(
    user_id: int,
    data: BlockUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_system_admin),
):
    """
    Блокировка вместо удаления: история бронирований и платежей
    должна сохраняться (ЛР № 1). Заблокированный не может войти.
    """
    if user_id == admin.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Нельзя заблокировать себя")

    user = get_user_or_404(user_id, db)
    user.is_blocked = data.is_blocked
    db.commit()
    db.refresh(user)
    return user


# ============================================================
# Парковки
# ============================================================

@router.get("/parkings", response_model=list[ParkingResponse])
def list_all_parkings(
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_system_admin),
):
    """Все парковки, включая отключённые."""
    parkings = db.query(Parking).order_by(Parking.id).all()
    counts = count_spots(db, [p.id for p in parkings])
    return [to_parking_response(p, counts[p.id]) for p in parkings]


@router.post("/parkings", response_model=ParkingResponse, status_code=status.HTTP_201_CREATED)
def create_parking(
    data: ParkingCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_system_admin),
):
    check_owner(data.owner_id, db)

    parking = Parking(**data.model_dump(), is_active=True)
    db.add(parking)
    db.commit()
    db.refresh(parking)

    counts = count_spots(db, [parking.id])
    return to_parking_response(parking, counts[parking.id])


@router.put("/parkings/{parking_id}", response_model=ParkingResponse)
def update_parking(
    parking_id: int,
    data: ParkingUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_system_admin),
):
    """Изменение названия, адреса, координат или владельца."""
    parking = get_parking_or_404(parking_id, db)
    changes = {k: v for k, v in data.model_dump(exclude_unset=True).items() if v is not None}

    if "owner_id" in changes:
        check_owner(changes["owner_id"], db)

    for field, value in changes.items():
        setattr(parking, field, value)

    db.commit()
    db.refresh(parking)

    counts = count_spots(db, [parking.id])
    return to_parking_response(parking, counts[parking.id])


@router.delete("/parkings/{parking_id}")
def deactivate_parking(
    parking_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_system_admin),
):
    """
    «Удаление» парковки — отключение. История сохраняется.
    ЛР № 4: нельзя, пока есть активные брони или назначенные сотрудники.
    """
    parking = get_parking_or_404(parking_id, db)

    if parking_has_active_bookings(parking.id, db):
        raise HTTPException(status.HTTP_409_CONFLICT, "На парковке есть активные бронирования")

    if db.query(ParkingEmployee.id).filter(ParkingEmployee.parking_id == parking.id).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Сначала снимите сотрудников с парковки")

    parking.is_active = False
    db.commit()
    return {"message": f"Парковка «{parking.name}» отключена"}


@router.post("/parkings/{parking_id}/restore", response_model=ParkingResponse)
def restore_parking(
    parking_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_system_admin),
):
    parking = get_parking_or_404(parking_id, db)
    parking.is_active = True
    db.commit()
    db.refresh(parking)

    counts = count_spots(db, [parking.id])
    return to_parking_response(parking, counts[parking.id])


# ============================================================
# Сотрудники парковок
# ============================================================

@router.get("/parkings/{parking_id}/employees", response_model=list[EmployeeResponse])
def list_employees(
    parking_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_system_admin),
):
    get_parking_or_404(parking_id, db)

    rows = (
        db.query(ParkingEmployee, User)
        .join(User, ParkingEmployee.user_id == User.id)
        .filter(ParkingEmployee.parking_id == parking_id)
        .order_by(User.last_name)
        .all()
    )
    return [employee_response(employee, user) for employee, user in rows]


@router.post(
    "/parkings/{parking_id}/employees",
    response_model=EmployeeResponse,
    status_code=status.HTTP_201_CREATED,
)
def assign_employee(
    parking_id: int,
    data: EmployeeAssign,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_system_admin),
):
    """
    Назначить администратора или охранника на парковку.
    ЛР № 4: сотрудник работает только на одной парковке —
    если он уже назначен на другую, он переводится.
    """
    parking = get_parking_or_404(parking_id, db)
    if not parking.is_active:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Парковка отключена")

    user = get_user_or_404(data.user_id, db)
    if user.role not in PARKING_STAFF_ROLES:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Назначить можно только администратора или охранника",
        )

    employee = db.query(ParkingEmployee).filter(ParkingEmployee.user_id == user.id).first()

    if employee is None:
        employee = ParkingEmployee(parking_id=parking.id, user_id=user.id)
        db.add(employee)
    else:
        employee.parking_id = parking.id

    db.commit()
    db.refresh(employee)
    return employee_response(employee, user)


@router.delete("/parkings/{parking_id}/employees/{user_id}")
def remove_employee(
    parking_id: int,
    user_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_system_admin),
):
    employee = (
        db.query(ParkingEmployee)
        .filter(ParkingEmployee.parking_id == parking_id, ParkingEmployee.user_id == user_id)
        .first()
    )
    if employee is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Сотрудник не назначен на эту парковку")

    db.delete(employee)
    db.commit()
    return {"message": "Сотрудник снят с парковки"}
