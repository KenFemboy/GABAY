"""To-do home and learner journey (Stage 16)."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.permissions import get_current_user, require_learner_readers
from app.db.session import get_db
from app.models.user import User
from app.schemas.home import Home, Journey
from app.services import home_service, journey_service, learner_service

router = APIRouter(prefix="/api", tags=["home"])


@router.get("/home", response_model=Home)
def get_home(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    """Role-specific to-do cards, limited to what the user may see."""
    return home_service.home(db, user)


@router.get("/learners/{learner_id}/journey", response_model=Journey)
def get_journey(learner_id: int, db: Session = Depends(get_db), user: User = Depends(require_learner_readers)) -> dict:
    """The 5-step tracker: Report -> Findings -> Goals -> IEP -> Tracking, and what this user does next."""
    learner = learner_service.get_visible_learner(db, learner_id, user)
    found = journey_service.journeys(db, [learner])[learner.id]
    return {"steps": found["steps"], "current": found["current"],
            "next_action": journey_service.next_action(learner, found, user.role)}
