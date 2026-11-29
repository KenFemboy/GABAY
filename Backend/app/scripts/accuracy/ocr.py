"""OCR accuracy: production extract_pages() on the synthetic samples vs their known text."""

from __future__ import annotations

import statistics
import tempfile
from dataclasses import dataclass
from pathlib import Path

from app.core.config import Settings, get_settings
from app.models.ocr import OcrPageSource, OcrPageStatus
from app.scripts.accuracy.metrics import Check, Section, cer, pct, wer
from app.scripts.make_ocr_samples import FILIPINO_NOTES, FORMAL_REPORT_PAGES, HEADER, REPORT_PAGES, make_samples
from app.services.ocr_service import TesseractEngine, extract_pages, tesseract_status

# (file, mime, expected lines per page, group per page)
SAMPLES = [
    ("01_text_layer_report.pdf", "application/pdf", REPORT_PAGES, ["text_layer"] * 3),
    ("07_formal_psych_report.pdf", "application/pdf", FORMAL_REPORT_PAGES, ["text_layer"] * 2),
    ("02_scanned_report_3p.pdf", "application/pdf", REPORT_PAGES, ["clean_scan"] * 3),
    ("04_faded_copy.pdf", "application/pdf", REPORT_PAGES[:2], ["clean_scan", "degraded"]),
    ("03_phone_photo.jpg", "image/jpeg", REPORT_PAGES[:1], ["photo"]),
    ("05_filipino_notes.png", "image/png", [FILIPINO_NOTES], ["filipino"]),
]
TARGETS = {"text_layer": 0.01, "clean_scan": 0.05, "photo": 0.10, "filipino": 0.10}
GROUP_LABEL = {"text_layer": "Digital PDF (text layer)", "clean_scan": "Clean scan", "photo": "Phone photo",
               "filipino": "Filipino/English notes", "degraded": "Degraded copy (designed to fail)"}


@dataclass
class PageScore:
    sample: str
    page: int
    group: str
    source: str
    cer: float
    wer: float
    confidence: float | None
    flagged: bool
    text: str


def measure(settings: Settings | None = None) -> list[PageScore] | None:
    """Per-page scores, or None when Tesseract (with every OCR_LANGUAGES pack) is not installed."""
    settings = settings or get_settings()
    if not tesseract_status(settings)["ocr_available"]:
        return None
    engine = TesseractEngine(settings)
    scores: list[PageScore] = []
    with tempfile.TemporaryDirectory() as tmp:
        make_samples(Path(tmp))
        for name, mime, pages, groups in SAMPLES:
            results = extract_pages((Path(tmp) / name).read_bytes(), mime, engine=engine, settings=settings)
            for result, lines, group in zip(results, pages, groups, strict=True):
                expected = "\n".join(HEADER + lines)
                flagged = result.status != OcrPageStatus.OK or (
                    result.source == OcrPageSource.OCR and result.confidence is not None
                    and result.confidence < settings.ocr_review_confidence)
                scores.append(PageScore(name, result.page_number, group, result.source.value,
                                        cer(expected, result.text), wer(expected, result.text),
                                        result.confidence, flagged, result.text))
    return scores


def section(scores: list[PageScore] | None, settings: Settings | None = None) -> Section:
    settings = settings or get_settings()
    s = Section("OCR")
    if scores is None:
        s.checks = [Check(f"CER, {GROUP_LABEL[g]}", "—", f"≤ {pct(t, 0)}", None) for g, t in TARGETS.items()]
        s.body.append("Tesseract (with the `OCR_LANGUAGES` language packs) is not installed here, so OCR was not measured.")
        return s
    by_group: dict[str, list[PageScore]] = {}
    for sc in scores:
        by_group.setdefault(sc.group, []).append(sc)
    for group, target in TARGETS.items():
        mean = statistics.mean(p.cer for p in by_group[group])
        s.checks.append(Check(f"Mean CER, {GROUP_LABEL[group]}", pct(mean), f"≤ {pct(target, 0)}", mean <= target))
    degraded = by_group["degraded"]
    flagged = sum(p.flagged for p in degraded)
    s.checks.append(Check("Degraded pages flagged for review", f"{flagged}/{len(degraded)}", "all",
                          flagged == len(degraded)))
    clean_flagged = sum(p.flagged for g in ("clean_scan", "text_layer") for p in by_group[g])
    s.checks.append(Check("Clean pages wrongly flagged", str(clean_flagged), "0", clean_flagged == 0))

    s.body += ["| Sample | Page | Kind | Source | CER | WER | Confidence | Flagged |",
               "|---|---|---|---|---|---|---|---|"]
    for p in scores:
        conf = "—" if p.confidence is None else f"{p.confidence:.0f}"
        s.body.append(f"| {p.sample} | {p.page} | {GROUP_LABEL[p.group]} | {p.source} | {pct(p.cer)} | {pct(p.wer)} "
                      f"| {conf} | {'yes' if p.flagged else 'no'} |")
    s.body += ["", f"CER/WER = character/word edit distance divided by the reference length, after lower-casing and "
               f"collapsing whitespace; page labels are ignored. Pages below a confidence of "
               f"{settings.ocr_review_confidence:.0f} are flagged for human review (`OCR_REVIEW_CONFIDENCE`). "
               f"Languages: `{settings.ocr_languages}`.",
               "",
               "Caution: these pages are rendered from text with a clean font, so the error rates are a best "
               "case. Real scans and phone photos (handwriting, stamps, skew, shadows) will score worse; "
               "measure again on anonymised real documents before relying on these numbers."]
    return s
