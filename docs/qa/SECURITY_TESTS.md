# GABAY security tests

Last run: 2026-11-29 (developer machine). The same checks run in CI on every pull request
(`.github/workflows/ci.yml`). All test data is synthetic.

## Result summary

| Check | Tool / test | Result |
|---|---|---|
| Every private API route needs a token (all routes from the OpenAPI schema, except health, version, config status, login and signed file links) | `tests/test_security.py::test_every_private_route_requires_a_token` | **Pass** (every route → 401) |
| Role matrix: 29 representative endpoints × 4 roles | `test_role_matrix` | **Pass** |
| Cross-learner access by ID: an unassigned Teacher on 29 learner-scoped URLs (assessment, document link, OCR, extraction, matching, recommendation, IEP, DOCX, ILAW, link, progress, evaluation, history) | `test_unassigned_teacher_cannot_reach_any_learner_record` | **Pass** (404, nothing changed, no data in errors) |
| Forged tokens: tampered signature, changed `sub`, `alg: none`, wrong key, expired, file token used as access token, missing claims, wrong scheme | `test_tampered_forged_and_expired_tokens_are_rejected` | **Pass** |
| Old tokens die after a password change and after deactivation | `test_old_tokens_die_after_password_change_and_deactivation` | **Pass** |
| Weak or default JWT secret refused outside development | `test_weak_jwt_secret_is_refused_outside_development` | **Pass** |
| SQL / wildcard / script metacharacters in every search parameter | `test_search_parameters_are_not_injectable` | **Pass** (after fix D-002) |
| Oversized and invalid input → 422 | `test_oversized_and_invalid_fields_are_rejected` | **Pass** |
| Mass assignment (`id`, `created_at`, `role`, `status` in request bodies) ignored | `test_mass_assignment_is_ignored` | **Pass** |
| Disguised uploads (HTML as PDF, SVG as PNG, EXE, PDF named JPG, empty) rejected | `test_disguised_uploads_are_rejected` + `test_assessments.py` | **Pass** |
| Unexpected errors: generic JSON, no stack trace, details logged server-side | `test_unexpected_errors_return_a_generic_message` | **Pass** (after fix D-006) |
| CORS only for the configured frontend origin | `test_cors_only_allows_the_frontend_origin` | **Pass** |
| Sign-in throttling, no account enumeration | `test_repeated_failed_sign_ins_are_throttled`, `test_throttle_window_expires` | **Pass** (new, D-005) |
| Audit log append-only (ORM, SQLite trigger, PostgreSQL trigger incl. TRUNCATE), no secrets/text in audit rows, log redaction, security headers | `tests/test_audit.py` | **Pass** (PostgreSQL trigger test run with `TEST_PG_URL`) |
| De-identification of the AI evidence package; validator rejects identifiers in AI output | `tests/test_evaluations.py`, `tests/test_accuracy.py` | **Pass** (after fix D-003) |
| Static analysis (bandit, medium + high severity) | `python -m bandit -r app -ll -c pyproject.toml` | **Pass**: 0 medium/high findings. 8 low findings reviewed and accepted: the development-only placeholder JWT secret (refused outside development), fixed passwords of the synthetic QA/E2E accounts, `random` used for synthetic sample data, and a `subprocess` call with a fixed argument list (alembic) in the test-database helper |
| Python dependencies | `python -m pip_audit -r requirements.txt` | **Pass**: no known vulnerabilities (after upgrades, D-001) |
| JavaScript dependencies | `npm audit --audit-level=high` | **Pass**: 0 vulnerabilities |
| Lint incl. bandit-style rules (`S`) and bug patterns (`B`) | `python -m ruff check .` | **Pass** |

Reproduce:

```powershell
cd Backend
python -m pytest tests/test_security.py tests/test_audit.py -q
python -m bandit -r app -ll -c pyproject.toml
python -m pip_audit -r requirements.txt
cd ..\Frontend
npm audit --audit-level=high
```

## Accepted risks and items outside the application

These are not covered by the tests above and must be handled by deployment or policy:

| Item | Why it is not in the app | Owner |
|---|---|---|
| HTTPS / HSTS | Belongs in the reverse proxy or hosting platform. Without HTTPS, tokens can be read on the network. | System Administrator (deployment) |
| Content-Security-Policy for the frontend pages | Set by the web server that serves `Frontend/dist`. | System Administrator |
| Multi-factor sign-in | Not built; mitigated by throttling, short sessions and audit logging. | Product decision |
| Database superuser could drop the audit triggers | Revoke the app role's rights (see `BACKUP_PROCEDURE.md` §6); no external write-once copy. | System Administrator / DPO |
| Penetration test by an independent party | Not done; recommended before handling real learner data at scale. | School / division |
| Throttling is per email | A distributed guessing attack across many emails is slowed only by the per-email limit; add per-IP limits at the proxy if exposed to the internet. | System Administrator |
