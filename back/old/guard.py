from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Violation, ParkingSpot, User
from app.schemas import ViolationResponse, ViolationCreate
from app.auth import get_current_guard
from datetime import datetime

router = APIRouter(prefix="/guard", tags=["guard"])


@router.get("/violations", response_model=list[ViolationResponse])
def get_pending_violations(db: Session = Depends(get_db), guard: User = Depends(get_current_guard)):
    violations = db.query(Violation).order_by(Violation.timestamp.desc()).all()
    return violations


@router.post("/violations")
def create_violation(
        violation_data: ViolationCreate,
        db: Session = Depends(get_db),
        guard: User = Depends(get_current_guard)
):
    """Создание нарушения охранником"""

    # Проверяем, существует ли место
    spot = db.query(ParkingSpot).filter(ParkingSpot.id == violation_data.spot_id).first()
    if not spot:
        raise HTTPException(404, "Парковочное место не найдено")

    # Создаём нарушение
    new_violation = Violation(
        spot_id=violation_data.spot_id,
        detected_plate=violation_data.detected_plate.upper(),
        booked_plate=violation_data.booked_plate.upper() if violation_data.booked_plate else None,
        guard_action="pending",
        resolved=False,
        timestamp=datetime.now()
    )

    db.add(new_violation)
    db.commit()
    db.refresh(new_violation)

    return {
        "id": new_violation.id,
        "spot_id": new_violation.spot_id,
        "detected_plate": new_violation.detected_plate,
        "booked_plate": new_violation.booked_plate,
        "guard_action": new_violation.guard_action,
        "timestamp": new_violation.timestamp,
        "resolved": new_violation.resolved
    }


@router.post("/violations/{violation_id}/resolve")
def resolve_violation(
        violation_id: int,
        action: str,
        db: Session = Depends(get_db),
        guard: User = Depends(get_current_guard)
):
    violation = db.query(Violation).get(violation_id)
    if not violation:
        raise HTTPException(404, "Violation not found")

    if action not in ["confirm", "fine"]:
        raise HTTPException(400, "Action must be 'confirm' or 'fine'")

    violation.guard_action = action
    violation.resolved = True
    db.commit()

    return {"msg": f"Violation resolved with action {action}"}