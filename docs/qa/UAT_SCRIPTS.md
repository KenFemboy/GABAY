# GABAY user acceptance test (UAT) scripts

**Who:** the SNED Coordinator, at least one Teacher, the School Head / SNED Focal and the System
Administrator, each testing with their own role. A developer can be present to take notes but
does not click.
**Where:** the QA system with synthetic data (never real learners). Before the session the
developer runs:

```powershell
cd Backend
python -m app.scripts.seed_qa --reset
```

and starts the API against `gabay_qa` (commands printed by the script; also in
`docs/RUN_COMMANDS.txt`, section G).

**Accounts** (password for all: `qa-only-password-2026`):

| Role | Email |
|---|---|
| System Administrator | qa.admin@example.test |
| SNED Coordinator | qa.coordinator@example.test |
| Teacher (odd-numbered learners: QA-0001, QA-0003, …) | qa.teacher1@example.test |
| Teacher (even-numbered learners: QA-0002, QA-0004, …) | qa.teacher2@example.test |

Every tenth learner (QA-0010, QA-0020, …) has no assigned teacher.
| School Head | qa.head@example.test |

**How to record:** for each step write **P** (pass) or **F** (fail) and a note. Every F gets a
row in `DEFECT_LOG.md` with the scenario ID. A step is a pass only if the expected result
happens without help.

The QA data has 40 learners (`QA-0001` to `QA-0040`) in the current school year, with IEPs
that are finalized, draft-only or missing, progress in every status, ILAW entries and
evaluations. Learner `QA-0015` is inactive and `QA-0017` is transferred.

---

## A. SNED Coordinator

| ID | Steps | Expected result | P/F | Notes |
|---|---|---|---|---|
| C-01 | Sign in. Open **Dashboard**. | Summary numbers for the current school year; no error. | | |
| C-02 | **Learners** → search `QA-001`. Filter Grade 3. Clear filters. | List narrows as typed; filter works; clearing shows all active learners. | | |
| C-03 | **Add learner** with a made-up name and code `UAT-0001` in the current school year. | Profile opens with the new learner; message "Created …". | | |
| C-04 | On the new learner, assign **QA Teacher Santos**. | Teacher appears under "Assigned teachers". | | |
| C-05 | **Assessments** → **New assessment** (formal) → upload `Backend/samples/07_formal_psych_report.pdf` (create samples with `python -m app.scripts.make_ocr_samples`). Click **Process document**. | Status goes Processing → Processed within about a minute (the worker must be running). | | |
| C-06 | **Review text**: correct a word on page 1 and **Save page**. Back on the profile, set the status to **Finalized**. | Saved; assessment shows Finalized and an **Analysis** button. | | |
| C-07 | **Analysis** → **Run extraction**. Check the findings against the report. Edit one finding, add one, then **Approve**. | Findings grouped by category with page references; approval succeeds. Note any finding the extractor missed (see D-007). | | |
| C-08 | **Goal suggestions** → **Run matching**. Accept one suggestion, edit the wording of another, reject a third with a reason. | Each decision is saved; accepted goals appear under "Selected goals". | | |
| C-09 | **IEP** tab → **Create IEP**. Fill the plan details, team, and each goal's baseline, then **Finalize**. | The checklist on the right empties; after finalizing the IEP is read-only. | | |
| C-10 | **Download DOCX** and open it in Word. | The document matches the IEP; no other learner's data. | | |
| C-11 | Open learner `QA-0005` (finalized IEP). **Progress** tab: read the chart of each goal. | Status labels (On track / Below aim / Met / No recent data / No data) match what the chart shows; the dashed aim line is visible. | | |
| C-12 | **Progress alerts** in the sidebar. | Lists goals that are below aim or without recent data, most urgent first. | | |
| C-13 | Learner with a finalized IEP → **Evaluations** → **Write manually**. Complete the summary and narratives, **Save**, **Finalize**. | Finalize refuses while the placeholder text remains; succeeds once complete; becomes read-only. | | |
| C-14 | (Only if AI drafting is enabled.) **Generate with AI…**: read the preview, then generate. | The preview shows no name, code, birth date, phone or email. The draft cites evidence IDs; every statement can be checked. | | |
| C-15 | **Analytics**: change grade and section; click a number. | Charts update; the drill-down list's total equals the number clicked. | | |
| C-16 | **Goal bank**: open a goal, edit it, archive a draft goal. | Changes saved; an edited goal used in an IEP gets a new version. | | |
| C-17 | **Audit log**: filter to your own actions today; open **Details** on one row; **Export CSV**. | Your actions from this session are listed; no passwords, document text or notes appear; the export is itself logged. | | |
| C-18 | A learner profile → **History** tab. | Shows who opened, changed and approved records, across modules. | | |
| C-19 | Edit learner `UAT-0001` → status **Transferred**. | Learner disappears from the active list and analytics, but the record and history remain. | | |

## B. Teacher (qa.teacher1)

| ID | Steps | Expected result | P/F | Notes |
|---|---|---|---|---|
| T-01 | Sign in. **Learners**. | Only learners assigned to you this school year are listed. | | |
| T-02 | In the browser address bar open `/learners/` + the id of a learner **not** in your list (ask the Coordinator for one). | "Learner not found"; nothing about the learner is shown. | | |
| T-03 | Open one of your learners with a finalized IEP → **ILAW** → **Log activity** for today. | Saved; suggested IEP goals appear with a similarity score. | | |
| T-04 | **Confirm** one suggestion, **Reject** another, link a goal by hand. | Each choice is saved and shown with your name. | | |
| T-05 | **Progress** → **Add data point** for a goal; enter a value above the target. | The point appears on the chart; the status updates (e.g. Met). | | |
| T-06 | Try to **Finalize** an IEP or an evaluation of your learner. | No Finalize button (Coordinator only). | | |
| T-07 | Edit a draft evaluation's narrative and **Save**. | Saved. | | |
| T-08 | Open **Analytics**. | Numbers cover only your assigned learners. | | |
| T-09 | Look for **Audit log** and **Users** in the sidebar. | Not shown. | | |

## C. School Head / SNED Focal

| ID | Steps | Expected result | P/F | Notes |
|---|---|---|---|---|
| H-01 | Sign in. **Learners**: open any learner. | All learners visible; no **Edit learner**, no assignment form. | | |
| H-02 | Open an IEP, an evaluation and an assessment. | Can read everything; no edit, finalize or upload buttons. | | |
| H-03 | **Analytics** and **Progress alerts**. | Whole-school numbers; drill-downs work. | | |
| H-04 | Download an IEP DOCX. | Downloads; the download appears in the learner's History. | | |

## D. System Administrator

| ID | Steps | Expected result | P/F | Notes |
|---|---|---|---|---|
| A-01 | Sign in. **Users** → **Add user** (Teacher) with a made-up email; sign in as that user in a private window. | The new account works. | | |
| A-02 | Edit that user: change the role to School Head, then set **Inactive**. | The private window's session ends on the next action; the user cannot sign in. | | |
| A-03 | In a private window, enter a wrong password 6 times for any email. | After 5 failures: "Too many failed sign-in attempts. Try again in 15 minutes." Same message for an email that does not exist. | | |
| A-04 | **Audit log**: filter type **Sign-in**. | The failed attempts and the throttling are listed with time and IP address. | | |
| A-05 | Try to open `/learners`. | "Access restricted": the Admin manages accounts, not learner records. | | |
| A-06 | Run a backup and a restore test (`docs/BACKUP_PROCEDURE.md` §2 and §4). | Backup files created; restore test prints `checksum OK` and `audit trigger = 2`. | | |

## E. Privacy and data protection (any role, with the DPO if possible)

| ID | Steps | Expected result | P/F | Notes |
|---|---|---|---|---|
| P-01 | Read `docs/PRIVACY_NOTICE.md` and `docs/RETENTION_POLICY.md`. | The DPO agrees with them or lists changes; the **[to confirm]** items are decided. | | |
| P-02 | Close the browser tab while signed in, then reopen GABAY. | You must sign in again (session ends with the tab). | | |
| P-03 | Leave GABAY idle past the session length (60 minutes by default) and click something. | "Your session has expired. Please sign in again." | | |

---

## Session record

| Date | Tester (name, role) | Scenarios run | Passed | Failed | Defects logged |
|---|---|---|---|---|---|
| | | | | | |
