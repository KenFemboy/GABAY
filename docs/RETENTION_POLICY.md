# GABAY Data Retention Policy (draft)

> **Draft for the school's Data Protection Officer (DPO).** Periods marked **[to confirm]**
> must be set from current DepEd records-management rules and the school's own policy. They
> are not invented here. GABAY does **not** delete anything automatically yet (see "How
> disposal works").

## Principles

- Keep personal data only as long as needed for SNEd services, legal duties and audit.
- Learner records follow the learner's school records. When a learner leaves (transferred or
  graduated), the record is marked *Transferred*/*Graduated*, not deleted, and is
  excluded from day-to-day lists and analytics.
- The audit trail is kept **permanently** and can never be shortened, edited or deleted from
  inside GABAY (school decision, 2026-11-29).

## Retention table

| Data | Where | Kept for | Then |
|---|---|---|---|
| Learner profile (identity, grade, section, status) | `learners` | while enrolled + **[to confirm]** years after leaving | secure deletion by the DPO (see below) |
| Teacher assignments | `learner_assignments` | same as the learner | deleted with the learner |
| Assessment documents (PDF / images) | private storage bucket (`documents`) | same as the learner **[to confirm]**; a removed document is deleted from storage at once | deleted from storage |
| OCR text and reviewed text | `ocr_pages` | same as its document | deleted with the assessment |
| Extracted findings (all versions) | `extraction_*` | same as the learner | deleted with the learner |
| IEPs (all versions and amendments) | `ieps`, `iep_*` | same as the learner **[to confirm]**; finalized versions are never edited | deleted with the learner |
| ILAW entries and goal links | `ilaw_*` | same as the learner | deleted with the learner |
| Progress records | `progress_records` | same as the learner | deleted with the learner |
| Year-end evaluations (incl. de-identified AI evidence and raw AI output) | `evaluations` | same as the learner **[to confirm]** | deleted with the learner |
| Goal bank and taxonomy | `goals`, `goal_*` | indefinitely (no personal data) | archived, not deleted, once used |
| Staff accounts | `users` | indefinitely; leavers are **deactivated**, not deleted (the audit log refers to them) | kept, inactive |
| **Audit log** | `audit_logs` | **permanently** | never deleted; protected by database triggers |
| Database + document backups | backup drive / off-site copy | 14 daily + 12 monthly sets (rolling) | overwritten by rotation; destroy media securely |
| Application logs (API and worker console output) | console / service log files | not kept by GABAY; if redirected to files, **90 days** recommended | delete or rotate |
| Data sent to OpenAI (only if AI drafting is enabled) | OpenAI API | per OpenAI's API data-retention terms **[to confirm]** | n/a |

## How disposal works today

GABAY has no automatic purge. When the DPO approves disposal of a learner's records:

1. Export what the school must keep on paper or in its records system (IEP DOCX, evaluation).
2. A System Administrator or developer deletes the learner row in the database. Child records
   (assessments, OCR, IEPs, ILAW, progress, evaluations) are removed by `ON DELETE CASCADE`.
   Documents in storage must be removed first (*Remove document* in GABAY, or a storage
   clean-up script).
3. The audit log **keeps** its entries about that learner (they hold ids and short labels, not
   record text). This is intended: it shows that the records existed and were disposed of.
4. Backups that still contain the learner expire through the normal rotation (at most 12
   months for monthly copies).
5. Record the disposal (who approved it, date, learner code) in the school's disposal register.

A guided disposal screen is a possible future improvement (see `docs/KNOWN_LIMITATIONS.txt`).

## Why the audit log is kept forever

- It proves who accessed sensitive learner data, which supports data-subject access requests
  and breach investigations.
- It contains no passwords, tokens, document text or record text, so the privacy cost is
  low. It holds staff names, IP addresses and browser descriptions, plus ids and short labels
  of learner records.
- Its size is small (a few hundred bytes per event). Revisit this decision if it ever becomes a
  storage problem. Any change must go through the DPO, because shortening it requires removing
  the database protection on purpose.
