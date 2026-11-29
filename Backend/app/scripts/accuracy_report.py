"""Measure OCR, extraction, matching and evaluation accuracy and write one report (Stage 15).

    python -m app.scripts.accuracy_report --out ../docs/qa
    python -m app.scripts.accuracy_report --out ../docs/qa --live-evaluation   # needs a billed OpenAI key

Uses only synthetic data and temporary/in-memory databases; the real database is never
touched. OCR is skipped (and reported as not measured) when Tesseract is not installed.
--strict exits with code 1 when any measured target fails.
"""

from __future__ import annotations

import argparse
import os
import platform
import sys
from datetime import date
from pathlib import Path

os.environ.setdefault("ENVIRONMENT", "test")  # nothing here may touch a real system

from app.core.config import get_settings  # noqa: E402
from app.scripts.accuracy import evaluation, extraction, matching, ocr  # noqa: E402
from app.scripts.accuracy.metrics import Section  # noqa: E402


def render(sections: list[Section]) -> str:
    settings = get_settings()
    lines = [
        "# GABAY accuracy report",
        "",
        f"Generated {date.today().isoformat()} by `python -m app.scripts.accuracy_report` "
        f"(Python {platform.python_version()}, embedding model `{settings.embedding_model}`, "
        f"OCR languages `{settings.ocr_languages}`). All inputs are synthetic.",
        "",
        "## Summary",
        "",
        "| Area | Measure | Result | Target | Verdict |",
        "|---|---|---|---|---|",
    ]
    for s in sections:
        for c in s.checks:
            lines.append(f"| {s.title} | {c.name} | {c.value} | {c.target} | **{c.verdict}** |")
    for s in sections:
        lines += ["", f"## {s.title}", "", *s.body]
    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out", help="folder for ACCURACY_REPORT.md (printed only when omitted)")
    parser.add_argument("--skip-matching", action="store_true", help="skip the matching benchmark (needs the model)")
    parser.add_argument("--live-evaluation", action="store_true", help="also call the real model (costs money)")
    parser.add_argument("--learners", type=int, default=20, help="synthetic learners for the evaluation checks")
    parser.add_argument("--strict", action="store_true", help="exit 1 if any measured target fails")
    args = parser.parse_args(argv)
    settings = get_settings()

    print("OCR...", flush=True)
    ocr_scores = ocr.measure(settings)
    print("Extraction...", flush=True)
    ocr_texts = None
    if ocr_scores:
        ocr_texts = {"informal_report": [p.text for p in ocr_scores if p.sample == "02_scanned_report_3p.pdf"]}
    sections = [ocr.section(ocr_scores, settings), extraction.section(extraction.measure(ocr_texts))]
    if not args.skip_matching:
        print("Matching...", flush=True)
        sections.append(matching.section(matching.measure(), settings.embedding_model))
    print("Evaluation...", flush=True)
    sections.append(evaluation.section(evaluation.measure(args.learners, live=args.live_evaluation)))

    text = render(sections)
    if args.out:
        out = Path(args.out)
        out.mkdir(parents=True, exist_ok=True)
        (out / "ACCURACY_REPORT.md").write_text(text, encoding="utf-8")
        print(f"Written to {out / 'ACCURACY_REPORT.md'}")
    else:
        print(text)
    failed = [f"{s.title}: {c.name}" for s in sections for c in s.checks if c.passed is False]
    for f in failed:
        print(f"FAIL  {f}")
    return 1 if (args.strict and failed) else 0


if __name__ == "__main__":
    sys.exit(main())
