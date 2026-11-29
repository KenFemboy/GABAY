"""Stage 15: accuracy regression guards (synthetic data). The full report is
python -m app.scripts.accuracy_report; matching needs the real model, so it is not run here."""

import pytest

from app.core.config import get_settings
from app.scripts.accuracy import evaluation, extraction, ocr
from app.scripts.accuracy.metrics import cer, levenshtein, overlap, wer
from app.services.ocr_service import tesseract_status


def test_metric_helpers():
    assert levenshtein("kitten", "sitting") == 3
    assert cer("Hello world", "hello  world") == 0
    assert wer("the cat sat", "the cat sat down") == pytest.approx(1 / 3)
    assert cer("Page 1 of 3\nabc", "abc") == 0  # page labels are ignored
    assert overlap("Has difficulty with subtraction.", "has difficulty with subtraction") == 1
    assert overlap("a b c d", "a b") == 0.5


def test_extraction_accuracy_targets():
    runs = extraction.measure()
    dev = extraction.total(runs["Clean text, dev set"])
    assert dev.f1 >= extraction.F1_TARGET_DEV, (dev.misses, dev.extras)
    # Held-out documents use unseen headings; guard against getting worse than measured (52%).
    assert extraction.total(runs["Clean text, heldout set"]).f1 >= 0.5


def test_extraction_scoring_rules():
    gold = [{"category": "need", "text": "Has difficulty with subtraction.", "domain": "mathematics"},
            {"category": "need", "text": "Speaks in short sentences.", "optional": True}]
    predicted = [{"category": "need", "text": "Has difficulty with subtraction", "domain": "reading"},
                 {"category": "need", "text": "Speaks in short sentences.", "domain": None},
                 {"category": "need", "text": "Something unrelated entirely here.", "domain": None}]
    prf = extraction.score(gold, predicted)["need"]
    assert (prf.tp, prf.fp, prf.fn) == (1, 1, 0)  # the optional match is neutral
    assert prf.domain_accuracy == 0


def test_evaluation_safeguards():
    r = evaluation.measure(learners=20)
    assert r.packages >= 5
    assert r.leaky_packages == []
    assert r.good_rejected == []
    missed = {name: (r.caught[name], total) for name, total in r.faults.items() if r.caught[name] < total}
    assert missed == {}


@pytest.mark.skipif(not tesseract_status(get_settings())["ocr_available"], reason="Tesseract with eng+fil not installed")
def test_ocr_accuracy_targets():
    scores = ocr.measure()
    section = ocr.section(scores)
    failed = [c.name for c in section.checks if c.passed is False]
    assert failed == []
