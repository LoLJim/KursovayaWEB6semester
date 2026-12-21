import os
import uuid
from datetime import timedelta
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.booking_service import now_utc
from app.database import get_db
from app.messaging import publish_image
from app.models import ParkingSpot, RecognitionTask, User
from app.routers.admin import check_parking_access
from app.routers.violations import get_staff
from app.schemas import RecognitionResponse

router = APIRouter(prefix="/guard", tags=["Распознавание номеров"])

UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", "/app/uploads")) / "recognition"
MAX_SIZE = 5 * 1024 * 1024  # 5 МБ
ALLOWED_TYPES = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}

# Если ML-сервис не ответил за это время — задача считается неудачной
RESULT_TIMEOUT = timedelta(minutes=2)


def photo_url(task: RecognitionTask) -> str:
    return f"/api/guard/recognitions/{task.id}/photo"


def to_response(task: RecognitionTask) -> RecognitionResponse:
    return RecognitionResponse(
        id=task.id,
        spot_id=task.spot_id,
        status=task.status,
        plate=task.plate,
        confidence=float(task.confidence) if task.confidence is not None else None,
        raw_text=task.raw_text,
        error=task.error,
        photo_url=photo_url(task),
        created_at=task.created_at,
        completed_at=task.completed_at,
    )


def get_task_for_user(task_id: int, user: User, db: Session) -> RecognitionTask:
    task = db.get(RecognitionTask, task_id)
    if task is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Задача распознавания не найдена")

    spot = db.get(ParkingSpot, task.spot_id)
    check_parking_access(user, spot.parking_id, db)
    return task


@router.post(
    "/spots/{spot_id}/recognize",
    response_model=RecognitionResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
def recognize(
    spot_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_staff),
):
    """Отправить фото автомобиля на распознавание. Результат — через GET /recognitions/{id}."""
    spot = db.get(ParkingSpot, spot_id)
    if spot is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Парковочное место не найдено")
    check_parking_access(user, spot.parking_id, db)

    extension = ALLOWED_TYPES.get(file.content_type or "")
    if extension is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Загрузите фото в формате JPG, PNG или WEBP")

    image = file.file.read(MAX_SIZE + 1)
    if len(image) > MAX_SIZE:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "Фото больше 5 МБ")
    if not image:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Пустой файл")

    # Имя файла генерируем сами — имя от пользователя не используем
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    path = UPLOAD_DIR / f"{uuid.uuid4().hex}{extension}"
    path.write_bytes(image)

    task = RecognitionTask(spot_id=spot.id, created_by=user.id, photo_path=str(path), status="pending")
    db.add(task)
    db.commit()
    db.refresh(task)

    try:
        publish_image(task.id, image)
    except Exception:
        task.status = "failed"
        task.error = "Сервис распознавания недоступен"
        db.commit()
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Сервис распознавания недоступен. Введите номер вручную",
        )

    return to_response(task)


@router.get("/recognitions/{task_id}", response_model=RecognitionResponse)
def get_recognition(
    task_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_staff),
):
    task = get_task_for_user(task_id, user, db)

    if task.status == "pending" and task.created_at and now_utc() - task.created_at > RESULT_TIMEOUT:
        task.status = "failed"
        task.error = "Сервис распознавания не ответил"
        task.completed_at = now_utc()
        db.commit()

    return to_response(task)


@router.get("/recognitions/{task_id}/photo")
def get_photo(
    task_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_staff),
):
    """Фото доступно только сотрудникам парковки."""
    task = get_task_for_user(task_id, user, db)
    path = Path(task.photo_path)
    if not path.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Фото не найдено")
    return FileResponse(path)
