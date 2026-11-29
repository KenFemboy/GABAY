# GABAY accuracy report

Generated 2026-11-30 by `python -m app.scripts.accuracy_report` (Python 3.14.6, embedding model `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`, OCR languages `eng+fil`). All inputs are synthetic.

## Summary

| Area | Measure | Result | Target | Verdict |
|---|---|---|---|---|
| OCR | Mean CER, Digital PDF (text layer) | 0.0% | ≤ 1% | **PASS** |
| OCR | Mean CER, Clean scan | 0.2% | ≤ 5% | **PASS** |
| OCR | Mean CER, Phone photo | 0.6% | ≤ 10% | **PASS** |
| OCR | Mean CER, Filipino/English notes | 0.0% | ≤ 10% | **PASS** |
| OCR | Degraded pages flagged for review | 1/1 | all | **PASS** |
| OCR | Clean pages wrongly flagged | 0 | 0 | **PASS** |
| Extraction | F1, Clean text, dev set | 100.0% | ≥ 85% | **PASS** |
| Extraction | F1, OCR text (scanned informal report) | 100.0% | report only | **info** |
| Extraction | F1, Clean text, heldout set | 52.2% | report only | **info** |
| Goal matching | Top-5 accuracy, domain filter off | 97.1% | ≥ 85% | **PASS** |
| Goal matching | Top-5 accuracy, domain filter on (default) | 97.1% | ≥ 85% | **PASS** |
| Goal matching | Top-1 accuracy, domain filter on | 79.4% | report only | **info** |
| Year-end evaluation (AI drafting safeguards) | Evidence packages with an identifier leak | 0/10 | 0 | **PASS** |
| Year-end evaluation (AI drafting safeguards) | Injected faults rejected by the validator | 140/140 (100.0%) | 100% | **PASS** |
| Year-end evaluation (AI drafting safeguards) | Correct drafts wrongly rejected | 0/10 | 0 | **PASS** |
| Year-end evaluation (AI drafting safeguards) | Live model drafts passing validation | — | ≥ 90% | **not measured** |

## OCR

| Sample | Page | Kind | Source | CER | WER | Confidence | Flagged |
|---|---|---|---|---|---|---|---|
| 01_text_layer_report.pdf | 1 | Digital PDF (text layer) | text_layer | 0.0% | 0.0% | — | no |
| 01_text_layer_report.pdf | 2 | Digital PDF (text layer) | text_layer | 0.0% | 0.0% | — | no |
| 01_text_layer_report.pdf | 3 | Digital PDF (text layer) | text_layer | 0.0% | 0.0% | — | no |
| 07_formal_psych_report.pdf | 1 | Digital PDF (text layer) | text_layer | 0.0% | 0.0% | — | no |
| 07_formal_psych_report.pdf | 2 | Digital PDF (text layer) | text_layer | 0.0% | 0.0% | — | no |
| 02_scanned_report_3p.pdf | 1 | Clean scan | ocr | 0.3% | 1.9% | 96 | no |
| 02_scanned_report_3p.pdf | 2 | Clean scan | ocr | 0.4% | 1.2% | 95 | no |
| 02_scanned_report_3p.pdf | 3 | Clean scan | ocr | 0.0% | 0.0% | 95 | no |
| 04_faded_copy.pdf | 1 | Clean scan | ocr | 0.3% | 1.9% | 95 | no |
| 04_faded_copy.pdf | 2 | Degraded copy (designed to fail) | ocr | 27.2% | 62.5% | 65 | yes |
| 03_phone_photo.jpg | 1 | Phone photo | ocr | 0.6% | 3.8% | 95 | no |
| 05_filipino_notes.png | 1 | Filipino/English notes | ocr | 0.0% | 0.0% | 93 | no |

CER/WER = character/word edit distance divided by the reference length, after lower-casing and collapsing whitespace; page labels are ignored. Pages below a confidence of 70 are flagged for human review (`OCR_REVIEW_CONFIDENCE`). Languages: `eng+fil`.

Caution: these pages are rendered from text with a clean font, so the error rates are a best case. Real scans and phone photos (handwriting, stamps, skew, shadows) will score worse; measure again on anonymised real documents before relying on these numbers.

## Extraction

**Clean text, dev set** (micro-averaged: precision 100.0%, recall 100.0%, F1 100.0%, domain correct 100.0%)

| Category | TP | FP | FN | Precision | Recall | F1 |
|---|---|---|---|---|---|---|
| diagnosis | 1 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| strength | 9 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| need | 10 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| present_level | 10 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| recommendation | 11 | 0 | 0 | 100.0% | 100.0% | 100.0% |

**OCR text (scanned informal report)** (micro-averaged: precision 100.0%, recall 100.0%, F1 100.0%, domain correct 100.0%)

| Category | TP | FP | FN | Precision | Recall | F1 |
|---|---|---|---|---|---|---|
| strength | 4 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| need | 5 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| present_level | 5 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| recommendation | 5 | 0 | 0 | 100.0% | 100.0% | 100.0% |

**Clean text, heldout set** (micro-averaged: precision 85.7%, recall 37.5%, F1 52.2%, domain correct 50.0%)

| Category | TP | FP | FN | Precision | Recall | F1 |
|---|---|---|---|---|---|---|
| strength | 0 | 0 | 4 | 100.0% | 0.0% | 0.0% |
| need | 3 | 1 | 2 | 75.0% | 60.0% | 66.7% |
| present_level | 0 | 0 | 2 | 100.0% | 0.0% | 0.0% |
| recommendation | 3 | 0 | 2 | 100.0% | 60.0% | 75.0% |

Missed: “Enjoys listening to stories and can retell the beginning of a story.”; “Writes her first name independently.”; “Magalang at sumusunod sa mga patakaran ng klase.”; “Mahusay sa pagguhit at pagkukulay.”; “Nahihirapan sa pagbuo ng pangungusap sa Ingles.”; “Kailangan ng tulong sa pagsulat ng mga numero.”; “Identifies 15 uppercase letters. Does not yet blend sounds.”; “Counts to 20 with one-to-one correspondence.”

Unexpected: “Current Performance Reading - Identifies 15 uppercase letters. Does no”

A finding counts as found when a prediction in the same category shares at least 80% of its words. The dev set is the samples the rules were written against, so its score is optimistic; the held-out set uses headings and wording the rules have not seen. Gold labels: `Backend/app/data/extraction_gold.json`.

## Goal matching

| Setting | Needs | Top-1 | Top-3 | Top-5 | MRR | Random top-5 |
|---|---|---|---|---|---|---|
| Domain filter on (default) | 68 | 79.4% | 91.2% | 97.1% | 0.858 | 82.3% |
| Domain filter off | 68 | 76.5% | 88.2% | 97.1% | 0.836 | 15.0% |

Model `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`; benchmark `Backend/app/data/matching_benchmark.json` (synthetic needs, English and Filipino). Full breakdown by language and domain: `python -m app.scripts.benchmark_matching`.

## Year-end evaluation (AI drafting safeguards)

| Injected fault | Drafts | Rejected |
|---|---|---|
| invented evidence ID | 10 | 10 |
| missing goal entry | 10 | 10 |
| duplicated goal entry | 10 | 10 |
| rating contradicts computed status | 10 | 10 |
| learner's name in text | 10 | 10 |
| learner code in text | 10 | 10 |
| birth date in text | 10 | 10 |
| email in text | 10 | 10 |
| phone number in text | 10 | 10 |
| unknown placeholder | 10 | 10 |
| empty summary | 10 | 10 |
| section without evidence | 10 | 10 |
| narrative far too long | 10 | 10 |
| staff name in text | 10 | 10 |

10 learners with a finalized IEP from the synthetic QA dataset (in memory). Each had a note planted with their full name, learner code, birth date, a staff name, a phone number and an email (10 notes).
Live model run: **not measured** (run with `--live` once the OpenAI account is billed; it sends one de-identified package per learner).
