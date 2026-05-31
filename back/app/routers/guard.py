from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Violation, User
from app.schemas import ViolationResponse
from app.auth import get_current_guard

router = APIRouter(prefix="/guard", tags=["guard"])

@router.get("/violations", response_model=list[ViolationResponse])
def get_pending_violations(db: Session = Depends(get_db), guard: User = Depends(get_current_guard)):
    violations = db.query(Violation).filter(Violation.resolved == False).order_by(Violation.timestamp.desc()).all()
    return violations

@router.post("/violations/{violation_id}/resolve")
def resolve_violation(violation_id: int, action: str, db: Session = Depends(get_db), guard: User = Depends(get_current_guard)):
    violation = db.query(Violation).get(violation_id)
    if not violation:
        raise HTTPException(404, "Violation not found")
    violation.guard_action = action
    violation.resolved = True
    db.commit()
    return {"msg": f"Violation resolved with action {action}"}