"""Stage 15: coverage for the worker entry point, extractor registry and session helper."""

import logging

import pytest
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings
from app.core.errors import APIError
from app.db import session as session_module
from app.services import embedding_service
from app.services.extraction.registry import get_extractor
from app.services.extraction.rules import RuleBasedExtractor
from app.services.ocr_service import OcrError
from app.workers import ocr_worker


def test_extractor_registry(monkeypatch):
    assert isinstance(get_extractor("rule"), RuleBasedExtractor)
    with pytest.raises(APIError) as disabled:
        get_extractor("ai")
    assert disabled.value.status_code == 409
    monkeypatch.setattr(get_settings(), "extraction_ai_enabled", True)
    with pytest.raises(APIError) as missing:
        get_extractor("ai")
    assert missing.value.status_code == 501
    with pytest.raises(APIError) as unknown:
        get_extractor("magic")
    assert unknown.value.status_code == 422


def test_get_db_yields_and_closes_a_session():
    generator = session_module.get_db()
    db = next(generator)
    assert isinstance(db, Session)
    generator.close()  # runs the finally block


class _Broken:
    model = "broken"

    def __init__(self, exc):
        self.exc = exc

    def embed(self, texts):
        raise self.exc


def test_reindex_failures_are_logged_not_fatal(db_session, caplog):
    factory = sessionmaker(bind=db_session.get_bind())
    db_session.commit()
    with caplog.at_level(logging.WARNING):
        ocr_worker.reindex_goals_if_needed(factory, _Broken(embedding_service.EmbeddingUnavailable("model missing")))
        ocr_worker.reindex_goals_if_needed(factory, _Broken(RuntimeError("boom")))
    # Nothing raised: embedding problems must never stop the worker.


def test_worker_once_with_no_jobs(db_session, storage, monkeypatch, caplog):
    factory = sessionmaker(bind=db_session.get_bind(), autoflush=False)
    monkeypatch.setattr(session_module, "SessionLocal", factory)
    monkeypatch.setattr(ocr_worker, "get_storage", lambda: storage)

    class NoTesseract:
        def __init__(self, settings):
            pass

        def check(self):
            raise OcrError("tesseract_missing", "Tesseract is not installed.")

    monkeypatch.setattr(ocr_worker, "TesseractEngine", NoTesseract)
    monkeypatch.setattr(ocr_worker, "reindex_goals_if_needed", lambda factory, embedder=None: None)
    with caplog.at_level(logging.INFO):
        ocr_worker.main(["--once"])
    assert "Tesseract is not installed." in caplog.text
