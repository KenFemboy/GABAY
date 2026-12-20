from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.permissions import (
    require_assessment_writers,
    require_document_deleters,
    require_learner_readers,
    require_report_uploaders,
    require_status_managers,
)
from app.db.session import get_db
from app.models.assessment import Assessment
from app.models.audit import AuditCategory
from app.models.ocr import OcrPageSource, OcrPageStatus
from app.models.user import User
from app.schemas.assessment import (
    AssessmentCreate,
    AssessmentList,
    AssessmentRead,
    AssessmentStatusUpdate,
    SignedUrlRead,
)
from app.schemas.ocr import OcrJobRead, OcrPageRead, OcrPageUpdate, OcrResultRead, OcrSummary
from app.services import assessment_service, audit, ocr_job_service
from app.services.storage_service import StorageBackend, get_storage

router = APIRouter(prefix="/api/assessments", tags=["assessments"])


def _audit(db: Session, user: User, assessment: Assessment, action: str, category: AuditCategory,
           summary: str, details: dict | None = None) -> None:
    audit.record(db, user=user, action=action, category=category, summary=summary,
                 entity=("assessment", assessment.id), learner_id=assessment.learner_id,
                 details=details, commit=True)


def _doc_details(assessment: Assessment) -> dict:
    """Document metadata safe for the audit log. The filename is left out because
    it may contain a learner's name; only its extension is kept."""
    doc = assessment.document
    if doc is None:
        return {}
    ext = doc.original_filename.rsplit(".", 1)[-1].lower() if "." in doc.original_filename else ""
    return {"document_id": doc.id, "extension": ext, "mime_type": doc.mime_type,
            "size_bytes": doc.file_size, "checksum_prefix": doc.checksum[:12]}


@router.get("", response_model=AssessmentList)
def list_assessments(
    learner_id: int,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    user: User = Depends(require_learner_readers),
) -> AssessmentList:
    items, total = assessment_service.list_assessments(
        db, user, learner_id, offset=offset, limit=limit
    )
    return AssessmentList(items=[AssessmentRead.model_validate(a) for a in items], total=total)


@router.post("", response_model=AssessmentRead, status_code=status.HTTP_201_CREATED)
def create_assessment(
    payload: AssessmentCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_report_uploaders),
) -> Assessment:
    assessment = assessment_service.create_assessment(db, user, payload)
    _audit(db, user, assessment, "assessment.create", AuditCategory.CHANGE, "Created assessment",
           {"assessment_type": assessment.assessment_type})
    return assessment


@router.get("/{assessment_id}", response_model=AssessmentRead)
def get_assessment(
    assessment_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_learner_readers),
) -> Assessment:
    return assessment_service.get_visible_assessment(db, assessment_id, user)


@router.patch("/{assessment_id}/status", response_model=AssessmentRead)
def change_status(
    assessment_id: int,
    payload: AssessmentStatusUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_status_managers),
) -> Assessment:
    assessment = assessment_service.get_visible_assessment(db, assessment_id, user)
    old = assessment.processing_status
    assessment = assessment_service.change_status(db, assessment, payload.status)
    _audit(db, user, assessment, "assessment.status", AuditCategory.CHANGE, "Changed assessment status",
           {"status": {"from": old, "to": assessment.processing_status}})
    return assessment


@router.post(
    "/{assessment_id}/process", response_model=AssessmentRead, status_code=status.HTTP_202_ACCEPTED
)
def process_assessment(
    assessment_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_report_uploaders),
) -> Assessment:
    """Queue reading (OCR) and return immediately; the worker does the work.

    Idempotent (Stage 16): if the document is already being read, the assessment is
    returned unchanged. After a failed read this is the "Try again" action.
    """
    assessment = assessment_service.get_visible_assessment(db, assessment_id, user)
    if ocr_job_service.has_pending_job(db, assessment.id):
        return assessment
    assessment = ocr_job_service.enqueue(db, user, assessment)
    _audit(db, user, assessment, "ocr.process", AuditCategory.CHANGE, "Queued OCR processing")
    return assessment


@router.get("/{assessment_id}/ocr", response_model=OcrResultRead)
def get_ocr(
    assessment_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_learner_readers),
) -> OcrResultRead:
    assessment = assessment_service.get_visible_assessment(db, assessment_id, user)
    pages = ocr_job_service.list_pages(db, assessment)
    job = ocr_job_service.latest_job(db, assessment.id)
    _audit(db, user, assessment, "ocr.view", AuditCategory.ACCESS, "Viewed OCR text",
           {"page_count": len(pages)})
    threshold = get_settings().ocr_review_confidence
    ocr_conf = [p.confidence for p in pages if p.source == OcrPageSource.OCR and p.confidence is not None]
    summary = OcrSummary(
        page_count=len(pages),
        failed_pages=sum(1 for p in pages if p.status == OcrPageStatus.FAILED),
        low_confidence_pages=sum(1 for c in ocr_conf if c < threshold),
        reviewed_pages=sum(1 for p in pages if p.reviewed_text is not None),
        mean_confidence=round(sum(ocr_conf) / len(ocr_conf), 1) if ocr_conf else None,
        review_confidence=threshold,
    )
    return OcrResultRead(
        job=OcrJobRead.model_validate(job) if job else None,
        pages=[OcrPageRead.model_validate(p) for p in pages],
        summary=summary,
    )


@router.put("/{assessment_id}/ocr/pages/{page_number}", response_model=OcrPageRead)
def update_ocr_page(
    assessment_id: int,
    page_number: int,
    payload: OcrPageUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_assessment_writers),
):
    assessment = assessment_service.get_visible_assessment(db, assessment_id, user)
    page = ocr_job_service.update_reviewed_text(db, user, assessment, page_number, payload.reviewed_text)
    _audit(db, user, assessment, "ocr.page_edit", AuditCategory.CHANGE, "Edited OCR page text",
           {"page_number": page_number, "cleared": payload.reviewed_text is None})
    return page


@router.post("/{assessment_id}/document", response_model=AssessmentRead)
def upload_document(
    assessment_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    storage: StorageBackend = Depends(get_storage),
    user: User = Depends(require_report_uploaders),
) -> Assessment:
    assessment = assessment_service.get_visible_assessment(db, assessment_id, user)
    assessment = assessment_service.upload_document(
        db, storage, user, assessment, file.file, file.filename
    )
    return _uploaded(db, user, assessment)


@router.post("/{assessment_id}/pages", response_model=AssessmentRead)
def upload_pages(
    assessment_id: int,
    files: list[UploadFile] = File(..., description="1-30 JPG or PNG photos, in page order"),
    db: Session = Depends(get_db),
    storage: StorageBackend = Depends(get_storage),
    user: User = Depends(require_report_uploaders),
) -> Assessment:
    """Photos of one report. They are joined into one PDF, then stored and read like a single upload."""
    assessment = assessment_service.get_visible_assessment(db, assessment_id, user)
    assessment = assessment_service.upload_pages(
        db, storage, user, assessment, [(f.file, f.filename) for f in files]
    )
    return _uploaded(db, user, assessment, photos=len(files))


def _uploaded(db: Session, user: User, assessment: Assessment, **details: int) -> Assessment:
    _audit(db, user, assessment, "document.upload", AuditCategory.CHANGE, "Uploaded document",
           {**_doc_details(assessment), **details})
    # Stage 16: start reading straight away; the page shows "Reading..." until it is ready.
    if get_settings().auto_process_uploads:
        assessment = ocr_job_service.enqueue(db, user, assessment)
        _audit(db, user, assessment, "ocr.process", AuditCategory.CHANGE, "Started reading the report",
               {"automatic": True})
    return assessment


@router.get("/{assessment_id}/document", response_model=SignedUrlRead)
def get_document_url(
    assessment_id: int,
    download: bool = False,
    db: Session = Depends(get_db),
    storage: StorageBackend = Depends(get_storage),
    user: User = Depends(require_learner_readers),
) -> SignedUrlRead:
    """Short-lived signed URL for preview (inline) or download (attachment)."""
    assessment = assessment_service.get_visible_assessment(db, assessment_id, user)
    url, expires_in = assessment_service.document_signed_url(storage, assessment, download=download)
    if download:
        _audit(db, user, assessment, "document.download", AuditCategory.ACCESS, "Downloaded document",
               _doc_details(assessment))
    else:
        _audit(db, user, assessment, "document.view", AuditCategory.ACCESS, "Previewed document",
               _doc_details(assessment))
    return SignedUrlRead(url=url, expires_in=expires_in)


@router.delete("/{assessment_id}/document", response_model=AssessmentRead)
def delete_document(
    assessment_id: int,
    db: Session = Depends(get_db),
    storage: StorageBackend = Depends(get_storage),
    user: User = Depends(require_document_deleters),
) -> Assessment:
    assessment = assessment_service.get_visible_assessment(db, assessment_id, user)
    details = _doc_details(assessment)
    assessment = assessment_service.delete_document(db, storage, assessment)
    _audit(db, user, assessment, "document.delete", AuditCategory.CHANGE, "Deleted document", details)
    return assessment
