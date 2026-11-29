# GABAY test plan and QA evidence (Stage 15)

## Scope

All modules of GABAY (learners, assessments and OCR, extraction, goal bank, matching, IEP, ILAW,
progress, evaluations, analytics, audit and security), tested with **synthetic data only**.

## Test levels and where they run

| Level | What | Tool | Where | Command |
|---|---|---|---|---|
| Lint and static security | Python bugs, imports, security patterns; React rules | ruff (+ bandit rules), bandit, ESLint | dev, CI | `python -m ruff check .` · `python -m bandit -r app -ll -c pyproject.toml` · `npm run lint` |
| Backend unit + API | Services, permissions, every API route, workflows | pytest (SQLite in memory) | dev, CI | `python -m pytest --cov=app` |
| PostgreSQL-only | Audit triggers, pgvector search (**`TEST_PG_URL` must be a throwaway database: the pgvector test drops every table**) | pytest + `TEST_PG_URL` | dev, CI | `$env:TEST_PG_URL=…; python -m pytest -k "postgres or pgvector"` |
| Frontend components | Screens and helpers with mocked API | Vitest + Testing Library | dev, CI | `npm test` |
| End-to-end | Full workflow in a real browser on the real stack (API, worker, PostgreSQL, model) | Playwright | dev, CI | `npm run e2e` |
| Accuracy | OCR, extraction, matching, evaluation safeguards | `app.scripts.accuracy_report` | dev (CI runs the regression guards) | `python -m app.scripts.accuracy_report --out ..\docs\qa` |
| Security | Auth, roles, IDOR, tokens, input, uploads, errors, CORS, throttling; dependency audits | pytest, pip-audit, npm audit | dev, CI | see `SECURITY_TESTS.md` |
| User acceptance | Real staff, by role, on the QA database | manual scripts | QA system | `UAT_SCRIPTS.md` |

## Environments

| Name | Database | Data | Purpose |
|---|---|---|---|
| Development | `gabay` | developer's synthetic records | daily development (never touched by tests or seeds) |
| QA / UAT | `gabay_qa` | `python -m app.scripts.seed_qa --reset` (40 synthetic learners, every status) | UAT, demos, manual checks |
| E2E | `gabay_e2e` | recreated on every `npm run e2e` | browser tests |
| Unit tests | SQLite in memory | per test | pytest |
| CI | PostgreSQL 18 + pgvector service, throwaway | per run | GitHub Actions |

Seeds and test helpers refuse to run with `ENVIRONMENT=production` or against the database in
`DATABASE_URL`.

## Checklist evidence (2026-11-29)

| Stage 15 item | Evidence | Status |
|---|---|---|
| Test database with synthetic learners | `app/scripts/seed_qa.py`; `gabay_qa` seeded with 40 learners, 20 finalized IEPs, 147 progress records, every goal status; analytics SQL checks 11/11 on it; dev DB counts unchanged | Done |
| Backend unit and API tests | 456 tests pass, 95% line coverage (`app/`), plus 2 PostgreSQL tests | Done |
| Frontend component tests | 9 files, 39 tests (login, route guard, navigation, history panel, audit log, drill-down, evaluation editor, charts, helpers) | Done |
| End-to-end test of the full workflow | `Frontend/e2e/full-workflow.spec.js` (learner → upload → OCR → review → extraction → approval → matching → IEP finalize + DOCX → ILAW link → progress → evaluation → analytics, audit, history) + `roles.spec.js`: 7 tests pass locally | Done (local); CI run pending first PR |
| OCR, extraction, matching and evaluation accuracy measured | `ACCURACY_REPORT.md`: all measured targets pass; extraction on held-out reports 52% F1 (D-007, open); live AI evaluation not measured (no billed key) | Done, with 2 noted gaps |
| Security tests passed | `SECURITY_TESTS.md`: all pass after fixes D-001, D-002, D-003, D-005, D-006 | Done |
| CI runs lint, build and tests on pull requests | `.github/workflows/ci.yml` (backend, frontend, e2e jobs) | Written and validated locally; **not yet run on GitHub** |
| User acceptance testing done; QA sign-off | `UAT_SCRIPTS.md`, `DEFECT_LOG.md`, `QA_SIGNOFF.md` prepared | **Pending staff** |

## Entry criteria for UAT

- CI green on the release branch; no open Critical or High defects.
- `gabay_qa` freshly seeded; API and worker running against it.
- Testers have their accounts and `UAT_SCRIPTS.md`.

## Exit criteria (sign-off)

See `QA_SIGNOFF.md`.
