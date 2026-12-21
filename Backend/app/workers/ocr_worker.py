"""OCR worker: claims queued OCR jobs from the database and processes them.

Run from Backend/ in its own terminal (or container):

    python -m app.workers.ocr_worker          # run until Ctrl+C
    python -m app.workers.ocr_worker --once   # process at most one job, then exit

Several workers may run at once; ``claim_next`` uses SKIP LOCKED.
"""

import argparse
import logging
import signal
import time
from collections.abc import Callable

from sqlalchemy.orm import Session

from app.core import log_redaction
from app.core.config import Settings, get_settings
from app.models.assessment import Assessment, Document
from app.models.audit import AuditCategory
from app.models.user import User
from app.services import ocr_job_service
from app.services.ocr_service import OcrEngine, OcrError, TesseractEngine, extract_pages
from app.services.storage_service import StorageBackend, StorageError, get_storage

logger = logging.getLogger("gabay.ocr_worker")

RECOVER_EVERY_SECONDS = 60
# Notifications that come from the passing of time (falling behind, reviews due, unused accounts).
NOTIFY_EVERY_SECONDS = 3600


def process_one(
    session_factory: Callable[[], Session],
    storage: StorageBackend,
    engine: OcrEngine,
    settings: Settings | None = None,
) -> bool:
    """Claim and process one job. Returns False when the queue is empty."""
    settings = settings or get_settings()
    db = session_factory()
    try:
        job = ocr_job_service.claim_next(db)
        if job is None:
            return False
        logger.info("Processing OCR job %s (attempt %s)", job.id, job.attempts)
        try:
            document = db.get(Document, job.document_id)
            if document is None:
                raise OcrError("document_missing", "The document no longer exists.")
            check = getattr(engine, "check", None)
            if check is not None:
                check()
            try:
                data = storage.get(document.storage_key)
            except StorageError as exc:
                raise OcrError(
                    "storage_unavailable", "The document could not be read from storage."
                ) from exc
            pages = extract_pages(data, document.mime_type, engine=engine, settings=settings)
            ocr_job_service.complete(db, job, pages, settings)
            failed = sum(1 for p in pages if p.status != "ok")
            logger.info("OCR job %s done: %s pages, %s failed", job.id, len(pages), failed)
            if settings.auto_extract_after_reading:
                _extract_after_reading(db, job)
        except OcrError as exc:
            logger.warning("OCR job %s failed: %s", job.id, exc.code)
            ocr_job_service.fail(db, job, exc.code, exc.message)
        except Exception:
            logger.exception("OCR job %s crashed", job.id)
            ocr_job_service.fail(
                db, job, "internal_error", "Processing failed unexpectedly. Try again later."
            )
        return True
    finally:
        db.close()


def _extract_after_reading(db: Session, job) -> None:
    """Stage 16: find the findings straight away (as the person who uploaded). Never fatal."""
    from app.services import audit, extraction_service

    try:
        assessment = db.get(Assessment, job.assessment_id)
        user = db.get(User, job.requested_by)
        if assessment is None or user is None or assessment.processing_status not in ("processed", "needs_review"):
            return
        version = extraction_service.auto_extract(db, user, assessment)
        if version is not None:
            audit.record(db, user=user, action="extraction.run", category=AuditCategory.CHANGE,
                         summary="Found findings automatically after reading", entity=("extraction", version.id),
                         learner_id=assessment.learner_id,
                         details={"assessment_id": assessment.id, "automatic": True,
                                  "finding_count": len(version.findings)},
                         commit=True)
    except Exception:  # noqa: BLE001 - reading succeeded; findings can still be found by hand
        db.rollback()
        logger.exception("Automatic extraction failed for OCR job %s", job.id)


def recover(session_factory: Callable[[], Session], settings: Settings) -> None:
    db = session_factory()
    try:
        ocr_job_service.recover_stale(db, settings)
    finally:
        db.close()
    reindex_goals_if_needed(session_factory)


def check_notifications(session_factory: Callable[[], Session]) -> None:
    """The hourly notification check. Never stops the worker."""
    from app.services import notification_service

    db = session_factory()
    try:
        made = notification_service.hourly(db)
        logger.info("Notification check done: %s", made)
    except Exception:  # noqa: BLE001 - try again next hour
        db.rollback()
        logger.exception("Notification check failed")
    finally:
        db.close()


def reindex_goals_if_needed(session_factory: Callable[[], Session], embedder=None) -> None:
    """Keep goal embeddings current (Stage 7). Failures are logged, never fatal."""
    from app.services import embedding_service

    db = session_factory()
    try:
        embedding_service.reindex_if_needed(db, embedder or embedding_service.get_embedder())
    except embedding_service.EmbeddingUnavailable as exc:
        db.rollback()
        logger.warning("Goal embeddings not updated: %s", exc)
    except Exception:
        db.rollback()
        logger.exception("Goal reindex failed")
    finally:
        db.close()


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="GABAY OCR worker")
    parser.add_argument("--once", action="store_true", help="process at most one job and exit")
    args = parser.parse_args(argv)

    log_redaction.install()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    from app.db.session import SessionLocal  # imported late so tests never touch the real DB

    settings = get_settings()
    storage = get_storage()
    engine = TesseractEngine(settings)
    try:
        engine.check()
        logger.info("Tesseract ready (languages: %s)", settings.ocr_languages)
    except OcrError as exc:
        # Keep running: jobs will fail with a clear message until it is installed.
        logger.error("%s", exc.message)

    recover(SessionLocal, settings)
    if args.once:
        process_one(SessionLocal, storage, engine, settings)
        return

    stopping = False

    def stop(signum, _frame) -> None:
        nonlocal stopping
        logger.info("Signal %s received; finishing the current job and stopping.", signum)
        stopping = True

    signal.signal(signal.SIGINT, stop)
    signal.signal(signal.SIGTERM, stop)

    last_recover = time.monotonic()
    last_notify = None
    logger.info("OCR worker started; polling every %ss", settings.ocr_worker_poll_seconds)
    while not stopping:
        if time.monotonic() - last_recover >= RECOVER_EVERY_SECONDS:
            recover(SessionLocal, settings)
            last_recover = time.monotonic()
        if last_notify is None or time.monotonic() - last_notify >= NOTIFY_EVERY_SECONDS:
            check_notifications(SessionLocal)
            last_notify = time.monotonic()
        try:
            worked = process_one(SessionLocal, storage, engine, settings)
        except Exception:  # database down etc.; keep the worker alive
            logger.exception("Worker loop error")
            worked = False
        if not worked:
            # Sleep in small steps so Ctrl+C is responsive.
            deadline = time.monotonic() + settings.ocr_worker_poll_seconds
            while not stopping and time.monotonic() < deadline:
                time.sleep(0.2)
    logger.info("OCR worker stopped.")


if __name__ == "__main__":
    main()
