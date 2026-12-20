"""Photos of one report are joined into one PDF (mockups, phase 6). All images are drawn here."""

import hashlib
import io

import pypdfium2 as pdfium
import pytest
from PIL import Image
from sqlalchemy import func, select
from test_assessments import (  # noqa: F401
    PDF,
    coord_headers,
    coordinator,
    make_assessment,
    make_learner,
    stored_files,
    upload,
)

from app.core.config import get_settings
from app.models.assessment import Document
from app.models.audit import AuditLog
from app.models.ocr import OcrJob
from app.models.user import Role
from app.services import report_pages

RED, GREEN, BLUE = (200, 30, 30), (30, 160, 60), (40, 60, 200)


def photo(color, size=(600, 800), fmt="JPEG", **save):
    out = io.BytesIO()
    Image.new("RGB", size, color).save(out, fmt, **save)
    return out.getvalue()


def send(client, headers, assessment_id, *photos):
    files = [("files", (name, data, "application/octet-stream")) for name, data in photos]
    return client.post(f"/api/assessments/{assessment_id}/pages", headers=headers, files=files)


@pytest.fixture
def report(make_learner, make_assessment):
    return make_assessment(make_learner()["id"])


def stored_pdf(storage):
    (path,) = stored_files(storage)
    return path.read_bytes()


def page_colors(data):
    """The middle pixel of every page, rounded so JPEG noise doesn't matter."""
    doc = pdfium.PdfDocument(data)
    images = [doc[i].render(scale=0.2).to_pil().convert("RGB") for i in range(len(doc))]
    return [max(range(3), key=im.getpixel((im.width // 2, im.height // 2)).__getitem__) for im in images]


def test_photos_become_one_pdf_in_the_order_sent(client, coord_headers, coordinator, report, storage, db_session):
    r = send(client, coord_headers, report["id"], ("b.png", photo(BLUE, fmt="PNG")), ("r.jpg", photo(RED)),
             ("g.jpeg", photo(GREEN)))
    assert r.status_code == 200, r.text
    document = r.json()["document"]
    assert document["mime_type"] == "application/pdf" and document["original_filename"] == "report-3-pages.pdf"
    assert r.json()["processing_status"] in ("uploaded", "processing")
    data = stored_pdf(storage)
    assert page_colors(data) == [2, 0, 1]  # blue, red, green
    row = db_session.scalar(select(Document))
    assert (row.checksum, row.file_size) == (hashlib.sha256(data).hexdigest(), len(data))
    log = db_session.scalar(select(AuditLog).where(AuditLog.action == "document.upload"))
    assert (log.details["photos"], log.details["extension"]) == (3, "pdf")


def test_reading_starts_by_itself(client, coord_headers, report, storage, db_session, monkeypatch):
    monkeypatch.setattr(get_settings(), "auto_process_uploads", True)
    assert send(client, coord_headers, report["id"], ("a.jpg", photo(RED))).json()["processing_status"] == "processing"
    assert db_session.scalar(select(func.count(OcrJob.id))) == 1


def test_same_photos_twice_are_a_duplicate(client, coord_headers, make_learner, make_assessment, storage):
    learner = make_learner()["id"]
    pages = [("a.jpg", photo(RED)), ("b.jpg", photo(BLUE))]
    assert send(client, coord_headers, make_assessment(learner)["id"], *pages).status_code == 200
    second = make_assessment(learner)["id"]
    r = send(client, coord_headers, second, *pages)
    assert (r.status_code, r.json()["error"]["code"]) == (409, "duplicate_document")
    assert send(client, coord_headers, second, *pages[::-1]).status_code == 200  # another order is another document


def test_sideways_phone_photos_are_turned_upright(client, coord_headers, report, storage):
    exif = Image.Exif()
    exif[0x0112] = 6  # the camera was held upright: show it turned 90 degrees
    send(client, coord_headers, report["id"], ("a.jpg", photo(RED, size=(800, 600), exif=exif)))
    width, height = pdfium.PdfDocument(stored_pdf(storage))[0].get_size()
    assert height > width


def test_big_photos_are_made_smaller_to_fit_the_limit(client, coord_headers, report, storage, monkeypatch):
    monkeypatch.setattr(get_settings(), "max_upload_mb", 2)
    noisy = io.BytesIO()
    Image.effect_noise((4200, 3200), 12).convert("RGB").save(noisy, "JPEG", quality=50)
    data = noisy.getvalue()
    assert 1.2e6 < len(data) < 2 * 1024 * 1024  # each is allowed; two together are too large
    r = send(client, coord_headers, report["id"], ("a.jpg", data), ("b.jpg", data))
    assert r.status_code == 200, r.text
    doc = pdfium.PdfDocument(stored_pdf(storage))
    assert len(doc) == 2 and r.json()["document"]["file_size"] <= 2 * 1024 * 1024
    assert max(doc[0].get_size()) * 300 / 72 >= 1990  # still large enough to read


def test_bad_pages_are_refused_and_nothing_is_stored(client, coord_headers, report, storage, monkeypatch):
    good = ("a.jpg", photo(RED))
    cases = [
        ([good, ("b.pdf", PDF)], 415, "unsupported_file_type", "on its own"),
        ([good, ("b.txt", b"hello")], 415, "unsupported_file_type", "Only"),
        ([good, ("b.png", photo(RED))], 415, "unsupported_file_type", "does not match"),
        ([good, ("b.jpg", photo(BLUE)[:300])], 422, "unreadable_photo", "Page 2"),
        ([good, ("b.jpg", b"")], 422, "empty_file", "empty"),
        ([good] * (report_pages.MAX_PAGES + 1), 422, "too_many_pages", "30"),
    ]
    for photos, status, code, words in cases:
        r = send(client, coord_headers, report["id"], *photos)
        assert (r.status_code, r.json()["error"]["code"]) == (status, code), r.text
        assert words in r.json()["error"]["message"]
    assert client.post(f"/api/assessments/{report['id']}/pages", headers=coord_headers).status_code == 422
    monkeypatch.setattr(report_pages, "MAX_PAGES", 1)
    assert send(client, coord_headers, report["id"], good, good).status_code == 422
    assert stored_files(storage) == []
    assert client.get(f"/api/assessments/{report['id']}", headers=coord_headers).json()["processing_status"] == "draft"


def test_a_report_keeps_one_document(client, coord_headers, report, storage):
    upload(client, coord_headers, report["id"])
    r = send(client, coord_headers, report["id"], ("a.jpg", photo(RED)))
    assert (r.status_code, r.json()["error"]["code"]) == (409, "document_exists")


@pytest.mark.parametrize("role", [Role.TEACHER, Role.SCHOOL_HEAD, Role.SYSTEM_ADMIN])
def test_only_the_coordinator_adds_pages(client, make_user, login, report, storage, role):
    r = send(client, login(make_user(role)), report["id"], ("a.jpg", photo(RED)))
    assert r.status_code == 403
    assert stored_files(storage) == []
