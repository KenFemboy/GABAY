# GABAY Privacy Notice (draft)

> **Draft for review.** The school's Data Protection Officer (DPO) and school head must review
> and approve this notice before GABAY is used with real learner data. Items marked
> **[to confirm]** need a decision or a check against current DepEd and National Privacy
> Commission (NPC) guidance. This draft is not legal advice.

**Personal information controller:** [School name], [address]
**Data Protection Officer:** [name], [email], [phone]
**Last updated:** [date of approval]

## 1. What GABAY is

GABAY is the school's system for supporting learners with special educational needs (SNEd).
Authorized staff use it to keep learner records, assessment reports, Individualized Education
Programs (IEPs), daily learning activity logs (ILAW), progress records and year-end
evaluations.

This notice explains what personal information GABAY holds, why, who can see it, how long it
is kept, how it is protected, and the rights of learners and their parents or guardians under
the **Data Privacy Act of 2012 (Republic Act No. 10173)**.

## 2. What information we collect

| Kind | Examples | Sensitive? |
|---|---|---|
| Learner identity | name, learner code, birth date, sex, grade, section, school year | Personal information |
| Assessment documents | uploaded reports (PDF or images) and the text read from them (OCR) | **Sensitive**: health and disability information |
| Findings and diagnoses | strengths, needs, present levels, diagnoses taken from the reports | **Sensitive** |
| IEP | goals, accommodations, services, team members, review dates | **Sensitive** |
| Daily activities and progress | ILAW entries, probe scores, work samples, observations, grades | **Sensitive** (education records) |
| Year-end evaluations | narrative report per learner and school year | **Sensitive** |
| Staff accounts | name, school email, role, sign-in times | Personal information |
| Audit log | who opened, changed or approved which record, when, and from which IP address and browser | Personal information (of staff) |

GABAY does not ask for or store the learner's home address, contact numbers, or
religion. Staff are asked not to type these into free-text fields.

## 3. Why we use it (purpose) and on what basis

We use the information only to:
1. plan, deliver and review SNEd services and the learner's IEP;
2. monitor the learner's progress and prepare year-end evaluations;
3. report summary numbers to school leadership (no names in the summaries);
4. keep the records secure and show who accessed or changed them (audit log).

**Basis for processing [to confirm with the DPO]:** the school's duty to provide inclusive
education and SNEd services under law and DepEd policy (for example the *Inclusive Education
Act*, RA 11650, and its implementing rules), and, where required, the written consent of the
parent or guardian. Sensitive personal information is processed only as allowed by Section 13
of the Data Privacy Act.

The information is **not** used for marketing, sold, or shared outside the purposes above.

## 4. Who can see it

Access depends on the staff member's role and is enforced by the server:

| Role | Access |
|---|---|
| SNED Coordinator | all learner records; approves extractions, finalizes IEPs and evaluations; manages the goal bank; sees the audit log of learner events |
| Teacher | only learners **assigned** to them for the school year; can add assessments, ILAW entries and progress |
| School Head / SNED Focal | reads all learner records and analytics; does not edit |
| System Administrator | manages staff accounts; sees the full audit log; **cannot** open learner records |

Every sign-in, every opening of a learner profile or document, every change and every approval
is recorded in the audit log (section 7).

## 5. Use of artificial intelligence (optional, off by default)

GABAY uses two kinds of automated help:

- **On the school's own server:** text recognition (OCR) of uploaded reports, rule-based
  extraction of findings, and matching of needs to goals using a language model that runs
  locally. No learner data leaves the server for these.
- **Optional AI-drafted year-end evaluations (OpenAI):** off unless the school turns it on. When
  it is on, a staff member must first **preview** exactly what will be sent and then click
  *Generate draft*. Only a **de-identified** evidence package is sent: no name, learner code,
  birth date, section or document text, and phone numbers and emails are removed from notes.
  OpenAI acts as a **personal information processor**. **[to confirm:** data processing
  agreement and OpenAI's API data-retention terms; whether the school accepts cross-border
  transfer**]**.

AI suggestions never decide anything by themselves. Every goal suggestion, activity link and
evaluation draft is reviewed, edited and approved by a staff member, and each decision is
recorded in the audit log, with the model and prompt version for AI drafts.

## 6. How long we keep it

See [RETENTION_POLICY.md](RETENTION_POLICY.md). In short: learner records are kept for the
period required by DepEd records rules **[to confirm]**, then disposed of securely. **Audit
records are kept permanently** and cannot be edited or deleted. Backups are rotated (14 daily
and 12 monthly copies).

## 7. How we protect it

- Sign-in with individual accounts; passwords stored only as Argon2 hashes; sessions expire.
- Role-based access checked on the server for every request; Teachers see only assigned learners.
- Documents are stored in a private storage bucket and opened only through short-lived signed
  links (60 seconds by default).
- **Audit log:** append-only; the database rejects any attempt to edit or delete an entry. It
  stores *what kind* of action happened, never passwords, tokens or the text of documents and
  records.
- Application logs mask tokens, keys and passwords.
- Security headers on the API; no framing of the app by other sites.
- Encrypted, tested backups (see [BACKUP_PROCEDURE.md](BACKUP_PROCEDURE.md)).
- Staff are trained not to download or print records unless necessary, and to sign out on
  shared computers (the session also ends when the browser tab closes).

## 8. Your rights

Learners and their parents or guardians have the right to:
- be **informed** about how their data is processed (this notice);
- **access** the learner's records and obtain a copy;
- **correct** inaccurate information;
- **object** to processing, or withdraw consent where processing is based on consent, subject
  to the school's legal duties;
- request **erasure or blocking** of data that is no longer needed or was unlawfully processed;
- **data portability** where applicable;
- **file a complaint** with the National Privacy Commission (privacy.gov.ph);
- be **indemnified** for damages from inaccurate or unauthorized use.

To use these rights, contact the DPO (top of this notice). We reply within **[to confirm:
number]** working days. Requests are checked to confirm the requester's identity and authority.

## 9. Data breaches

If a breach is likely to put learners at real risk of serious harm, the school will notify the
NPC and the affected families within the period set by NPC rules **[to confirm: currently
72 hours from knowledge of the breach]**. Procedure: [BACKUP_PROCEDURE.md](BACKUP_PROCEDURE.md),
section "If something goes wrong".

## 10. Changes to this notice

The latest approved version is kept with the school's records and shown to staff in GABAY.
Material changes will be communicated to parents and guardians.
