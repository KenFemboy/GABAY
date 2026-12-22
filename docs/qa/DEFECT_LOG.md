# GABAY defect log

Record every problem found during testing (automated QA, developer dry runs, UAT). Severity:

| Severity | Meaning | Release rule |
|---|---|---|
| Critical | Data loss, privacy breach, or a core task impossible for everyone | must be fixed before sign-off |
| High | A core task blocked for some users, or a security weakness | must be fixed before sign-off |
| Medium | Wrong result or a task needing a workaround | fix, or accept in writing on `QA_SIGNOFF.md` |
| Low | Cosmetic or minor inconvenience | may be accepted |

Status: Open → Fixed (with test) → Verified (by the person who reported it) / Accepted (risk accepted at sign-off).

## Log

| ID | Found | By / how | Area | Severity | Description (steps → expected vs actual) | Status | Fix |
|---|---|---|---|---|---|---|---|
| D-001 | 2026-11-29 | Dev / `pip-audit` | Dependencies | High | `starlette 0.47.3` (12 advisories), `PyJWT 2.10.1` (22) and `python-dotenv 1.1.1` (2) had published vulnerabilities. | Fixed | Upgraded to FastAPI 0.165.0 / Starlette 1.10.0, PyJWT 2.15.0, python-dotenv 1.2.2. Full suite green; `pip-audit` clean; CI runs it on every PR. |
| D-002 | 2026-11-29 | Dev / security tests | Search | Medium | Searching learners, users, goals or the audit log for `%` or `_` matched every record (LIKE wildcards not escaped). Results stayed limited to records the user may see, so nothing leaked. | Fixed | `app.db.base.contains_pattern` escapes `%`, `_`, `\`; used by all four searches. `test_search_parameters_are_not_injectable`. |
| D-003 | 2026-11-29 | Dev / accuracy benchmark | AI evaluation | Medium | The AI-draft validator rejected names, codes, birth dates, staff names and emails, but **not phone numbers** (0/10 injected drafts caught). The evidence package itself was already scrubbed. | Fixed | `find_leaks` now flags phone numbers; benchmark 10/10; `test_evaluation_safeguards`. |
| D-004 | 2026-11-29 | Dev / E2E test | IEP / progress | Medium | Create an IEP (start = today), then move the IEP start date earlier → goals kept the old start date, so progress dated between the two dates was refused by the form. | Fixed | `iep_service.update_iep` moves goal start/target/review dates that still equal the old IEP defaults; dates set by hand are kept. `test_changing_the_iep_period_moves_default_goal_dates`. |
| D-005 | 2026-11-29 | Dev / security review | Sign-in | Medium | Unlimited password guessing was possible (known limitation from Stage 14). | Fixed | 5 failed sign-ins per email in 15 minutes → HTTP 429 (`LOGIN_MAX_FAILURES`, `LOGIN_LOCKOUT_MINUTES`), same response for unknown emails. `test_repeated_failed_sign_ins_are_throttled`. |
| D-006 | 2026-11-29 | Dev / security tests | API errors | Low | An unexpected server error returned a plain-text 500 instead of the standard JSON error shape. | Fixed | Catch-all handler returns a generic JSON error and logs details server-side (redacted). `test_unexpected_errors_return_a_generic_message`. |
| D-007 | 2026-11-29 | Dev / accuracy benchmark | Extraction | Medium | On two held-out reports with unfamiliar headings ("Areas of Strength", "Areas of Concern", "Mga Kalakasan", "Mga Rekomendasyon") the rule extractor found only 38% of the findings (F1 52%). Staff can add the missing findings by hand on the review screen. | **Open** | Decide at sign-off: accept (staff review every extraction anyway) or extend the heading vocabulary using anonymised real reports, then re-measure. |
| D-008 | 2026-11-29 | Dev / incident | Test suite | High | `test_pgvector_search_matches_numpy` drops every table in `TEST_PG_URL`. It was run with `TEST_PG_URL` set to the development database, which wiped all development records (synthetic; no backup existed). Separately, the test compared tied scores in a fixed order and failed between PostgreSQL and numpy. | Fixed | The test now refuses to run when `TEST_PG_URL` is the app's own database (outside CI), and orders ties by goal code; `TEST_PLAN.md` warns that `TEST_PG_URL` must be a throwaway database. The dev database was rebuilt (migrations + seed learners + draft goal bank). Lesson: take a backup before database work. |
| D-009 | 2026-12-22 | User report (Teacher, browser) | Learner page | Medium | 1. Open a learner at step 1 (`/learners/:id?tab=assessments`). 2. Press **Continue: Report** under the tracker. Expected: something happens. Actual: nothing; the button linked to the tab that was already open, and when it did switch tabs the tabs were below the fold. It also ignored the role: a Teacher was told to continue a step only the SNED Coordinator can do. Workaround: the tabs further down. | Fixed | The journey endpoint now returns `next_action` for the signed-in user (the same rule as the Learners list). The button shows only that action, with its own label (for example **Add a report**), and nothing when the next step is someone else's. Tracker links to a tab of the same page scroll down to the tabs. `test_journey_next_action_depends_on_the_role`, `StepTracker.test.jsx`, and a browser check as Coordinator, Teacher and School Head. |

## Template for new entries

| ID | Found | By / how | Area | Severity | Description (steps → expected vs actual) | Status | Fix |
|---|---|---|---|---|---|---|---|
| D-0xx | YYYY-MM-DD | Name / UAT scenario ID | | | 1. … 2. … Expected: … Actual: … | Open | |
