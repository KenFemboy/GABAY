# GABAY QA sign-off

Release / version: ____________________   Date: ____________________

GABAY may be used with real learner data only after every line below is checked or explicitly
waived with a reason, and the people in the last section have signed.

## Exit criteria

| # | Criterion | Evidence | Status at preparation (2026-11-29) | Checked |
|---|---|---|---|---|
| 1 | All CI jobs (backend, frontend, e2e) green on the release commit | GitHub Actions run link: ________ | Passing locally; first GitHub run pending | ☐ |
| 2 | Backend tests pass; line coverage ≥ 85% | CI log / `pytest --cov` | 456 pass, 95% | ☐ |
| 3 | Frontend component tests and build pass | CI log | 39 pass; build OK | ☐ |
| 4 | End-to-end workflow passes | CI log / `npm run e2e` | 7 pass locally | ☐ |
| 5 | Accuracy targets met, or waived below | `ACCURACY_REPORT.md` | All measured targets pass | ☐ |
| 6 | Security tests and dependency audits pass | `SECURITY_TESTS.md` | Pass | ☐ |
| 7 | No open Critical or High defects | `DEFECT_LOG.md` | None open | ☐ |
| 8 | Open Medium defects fixed or accepted below | `DEFECT_LOG.md` | D-007 open (extraction on unfamiliar headings) | ☐ |
| 9 | UAT: every scenario run by the matching role; pass rate ≥ 95%; all failures logged | `UAT_SCRIPTS.md` session record | Not started | ☐ |
| 10 | Privacy notice, retention policy and backup procedure approved by the DPO; **[to confirm]** items decided | `docs/PRIVACY_NOTICE.md`, `RETENTION_POLICY.md`, `BACKUP_PROCEDURE.md` | Drafts | ☐ |
| 11 | Backup scheduled and one restore test passed on the production server | backup log | Tested on development only | ☐ |
| 12 | HTTPS in front of the API and frontend; `JWT_SECRET_KEY` set to a strong random value; `ENVIRONMENT=production` | deployment check | Not deployed | ☐ |

## Waivers and accepted risks

| Item | Reason for accepting | Accepted by |
|---|---|---|
| Live AI evaluation accuracy not measured (OpenAI billing not set up; AI drafting stays **off** until measured with `accuracy_report --live-evaluation`) | | |
| D-007: rule extraction misses findings under unfamiliar headings; staff review and complete every extraction | | |
| Accuracy measured on synthetic documents only; re-measure on anonymised real documents | | |
| Known limitations in `docs/KNOWN_LIMITATIONS.txt` | | |
| | | |

## Sign-off

| Role | Name | Decision (approve / approve with conditions / reject) | Signature | Date |
|---|---|---|---|---|
| SNED Coordinator | | | | |
| School Head / SNED Focal | | | | |
| Data Protection Officer | | | | |
| System Administrator | | | | |
| Developer | | | | |

Conditions (if any): _______________________________________________________________
