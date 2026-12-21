"""Activity templates for Log the week. Each person sees and changes only their own."""

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.permissions import require_assessment_writers
from app.db.session import get_db
from app.models.activity_template import MAX_TEMPLATES, ActivityTemplate
from app.models.audit import AuditCategory
from app.models.user import User
from app.schemas.activity_template import TemplateCreate, TemplateList, TemplateRead, TemplateUpdate
from app.services import activity_template_service as templates
from app.services import audit

router = APIRouter(prefix="/api", tags=["activity-templates"])


def _audit(db: Session, user: User, template: ActivityTemplate, action: str, summary: str) -> None:
    # The template's words stay out of the log: a teacher may have typed anything there.
    audit.record(db, user=user, action=action, category=AuditCategory.CHANGE, summary=summary,
                 entity=("activity_template", template.id), details={"skills": len(template.skills)}, commit=True)


@router.get("/activity-templates", response_model=TemplateList)
def list_templates(db: Session = Depends(get_db), user: User = Depends(require_assessment_writers)) -> TemplateList:
    return TemplateList(items=templates.mine(db, user), limit=MAX_TEMPLATES)


@router.post("/activity-templates", response_model=TemplateRead, status_code=status.HTTP_201_CREATED)
def create_template(payload: TemplateCreate, db: Session = Depends(get_db),
                    user: User = Depends(require_assessment_writers)) -> ActivityTemplate:
    template = templates.create(db, user, payload.model_dump())
    _audit(db, user, template, "template.create", "Saved an activity template")
    return template


@router.patch("/activity-templates/{template_id}", response_model=TemplateRead)
def update_template(template_id: int, payload: TemplateUpdate, db: Session = Depends(get_db),
                    user: User = Depends(require_assessment_writers)) -> ActivityTemplate:
    template = templates.update(db, user, templates.get_mine(db, user, template_id), payload.model_dump(exclude_none=True))
    _audit(db, user, template, "template.update", "Changed an activity template")
    return template


@router.delete("/activity-templates/{template_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_template(template_id: int, db: Session = Depends(get_db),
                    user: User = Depends(require_assessment_writers)) -> Response:
    template = templates.get_mine(db, user, template_id)
    db.delete(template)
    _audit(db, user, template, "template.delete", "Deleted an activity template")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
