"""Extraction accuracy: the rule-based extractor vs hand-labelled findings (app/data/extraction_gold.json)."""

from __future__ import annotations

import json
from pathlib import Path

from app.scripts import make_ocr_samples
from app.scripts.accuracy.metrics import PRF, Check, Section, overlap, pct
from app.services.extraction.rules import RuleBasedExtractor
from app.services.extraction.schema import FindingCategory, PageText

GOLD_FILE = Path(__file__).resolve().parents[2] / "data" / "extraction_gold.json"
MATCH_THRESHOLD = 0.8
F1_TARGET_DEV = 0.85
CATEGORIES = [c.value for c in FindingCategory]


def load_gold(path: Path = GOLD_FILE) -> list[dict]:
    return json.loads(path.read_text(encoding="utf-8"))["documents"]


def document_pages(doc: dict) -> list[list[str]]:
    if "pages" in doc:
        return doc["pages"]
    source = getattr(make_ocr_samples, doc["source"])
    return [source] if source and isinstance(source[0], str) else source


def page_texts(pages: list[list[str]]) -> list[PageText]:
    return [PageText(page_number=i + 1, text="\n".join(make_ocr_samples.HEADER + lines)) for i, lines in enumerate(pages)]


def score(gold: list[dict], predicted: list[dict]) -> dict[str, PRF]:
    """Greedy best match per category (token overlap >= MATCH_THRESHOLD)."""
    result = {c: PRF() for c in CATEGORIES}
    for category in CATEGORIES:
        golds = [g for g in gold if g["category"] == category]
        preds = [p for p in predicted if p["category"] == category]
        pairs = sorted(((overlap(g["text"], p["text"]), gi, pi) for gi, g in enumerate(golds) for pi, p in enumerate(preds)),
                       reverse=True)
        used_g, used_p = set(), set()
        prf = result[category]
        for sim, gi, pi in pairs:
            if sim < MATCH_THRESHOLD or gi in used_g or pi in used_p:
                continue
            used_g.add(gi)
            used_p.add(pi)
            g, p = golds[gi], preds[pi]
            if g.get("optional"):
                continue  # neither rewarded nor penalised
            prf.tp += 1
            if "domain" in g:
                prf.domain_scored += 1
                prf.domain_right += g["domain"] == p["domain"]
        for gi, g in enumerate(golds):
            if gi not in used_g and not g.get("optional"):
                prf.fn += 1
                prf.misses.append(g["text"])
        for pi, p in enumerate(preds):
            if pi not in used_p:
                prf.fp += 1
                prf.extras.append(p["text"])
    return result


def extract(pages: list[PageText]) -> list[dict]:
    findings = RuleBasedExtractor().extract(pages).findings
    return [{"category": f.category.value, "domain": f.domain.value if f.domain else None, "text": f.text}
            for f in findings]


def measure(ocr_texts: dict[str, list[str]] | None = None) -> dict[str, dict[str, PRF]]:
    """{run name: {category: PRF}} for the dev set, the held-out set and (optionally) OCR output.

    ``ocr_texts`` maps a gold document id to OCR page texts (end-to-end run).
    """
    runs: dict[str, dict[str, PRF]] = {}
    for doc in load_gold():
        pages = page_texts(document_pages(doc))
        per_doc = score(doc["findings"], extract(pages))
        _merge(runs.setdefault(f"Clean text, {doc['set']} set", _empty()), per_doc)
        if ocr_texts and doc["id"] in ocr_texts:
            ocr_pages = [PageText(page_number=i + 1, text=t) for i, t in enumerate(ocr_texts[doc["id"]])]
            _merge(runs.setdefault("OCR text (scanned informal report)", _empty()),
                   score(doc["findings"], extract(ocr_pages)))
    return runs


def _empty() -> dict[str, PRF]:
    return {c: PRF() for c in CATEGORIES}


def _merge(into: dict[str, PRF], new: dict[str, PRF]) -> None:
    for c, prf in new.items():
        into[c].add(prf)


def total(run: dict[str, PRF]) -> PRF:
    out = PRF()
    for prf in run.values():
        out.add(prf)
    return out


def section(runs: dict[str, dict[str, PRF]]) -> Section:
    s = Section("Extraction")
    for name, run in runs.items():
        t = total(run)
        target = F1_TARGET_DEV if "dev set" in name and name.startswith("Clean") else None
        s.checks.append(Check(f"F1, {name}", pct(t.f1), f"≥ {pct(target, 0)}" if target else "report only",
                              t.f1 >= target if target else None))
    for name, run in runs.items():
        t = total(run)
        s.body += [f"**{name}** (micro-averaged: precision {pct(t.precision)}, recall {pct(t.recall)}, "
                   f"F1 {pct(t.f1)}, domain correct {pct(t.domain_accuracy)})", "",
                   "| Category | TP | FP | FN | Precision | Recall | F1 |", "|---|---|---|---|---|---|---|"]
        for category, prf in run.items():
            if prf.tp + prf.fp + prf.fn:
                s.body.append(f"| {category} | {prf.tp} | {prf.fp} | {prf.fn} | {pct(prf.precision)} | "
                              f"{pct(prf.recall)} | {pct(prf.f1)} |")
        misses = [m for prf in run.values() for m in prf.misses]
        extras = [e for prf in run.values() for e in prf.extras]
        if misses:
            s.body += ["", "Missed: " + "; ".join(f"“{m[:70]}”" for m in misses[:8])]
        if extras:
            s.body += ["", "Unexpected: " + "; ".join(f"“{e[:70]}”" for e in extras[:8])]
        s.body.append("")
    s.body.append(f"A finding counts as found when a prediction in the same category shares at least "
                  f"{pct(MATCH_THRESHOLD, 0)} of its words. The dev set is the samples the rules were written "
                  "against, so its score is optimistic; the held-out set uses headings and wording the rules "
                  "have not seen. Gold labels: `Backend/app/data/extraction_gold.json`.")
    return s
