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
| C-01 | Sign in. | You land on **Home**: to-do cards (reports to check, goals to choose, unfinished IEPs, goals falling behind…), most urgent first, each with one button. Switch **EN / FIL** in the header: the home changes language. | | |
| C-02 | **Learners** → search `QA-001`. Filter Grade 3. Clear filters. | List narrows as typed; filter works; clearing shows all active learners. | | |
| C-03 | **Add learner** with a made-up name and code `UAT-0001` in the current school year. | Profile opens with the new learner; message "Created …". | | |
| C-04 | On the new learner, assign **QA Teacher Santos**. | Teacher appears under "Assigned teachers". | | |
| C-05 | **Assessments** → **Add the report** (formal) → upload `Backend/samples/07_formal_psych_report.pdf` (create samples with `python -m app.scripts.make_ocr_samples`). | Reading starts by itself: the status shows **Reading…**, then **Needs your check** within about a minute (the worker must be running), with the message "A report is ready to check". The tracker moves to **Findings**. | | |
| C-06 | Click **Check what GABAY found**. | One screen: the report on the left, the findings on the right (already found). Only uncertain findings have a "!" with the reason; clicking "See page N" shows that page. | | |
| C-07 | **Fix the text of this page** on page 1, **Save the text**, then **Update the findings**. Edit one finding, remove one (then **Undo**), add one GABAY missed, then **Looks right, approve**. | The banner disappears after updating; Undo brings the removed finding back; approval opens **Choose goals** and the report shows **Done**. Note any finding GABAY missed (see D-007). | | |
| C-08 | **Find goals**. Read the "Strong match" / "Possible match" labels and the "Why:" lines. Click **Accept all strong matches**, then **Undo** in the message; accept them again. Change the wording of one, choose **Not this one** for another. | No scores or percentages are shown as "match"; Undo resets the accepted goals; chosen goals appear under "Chosen goals". | | |
| C-09 | **IEP** tab → **Create IEP**. Fill the plan details and team (no Save button), open each goal with **Edit**, fill the baseline, click **Done**. Remove a goal and **Undo**. Reload the page, then **Finalize**. | "Saved hh:mm" appears after typing; after reload everything is still there; Undo puts the goal back in place; the checklist empties; after finalizing the IEP is read-only. | | |
| C-10 | **Download DOCX** and open it in Word. | The document matches the IEP; no other learner's data. | | |
| C-11 | Open learner `QA-0005` (finalized IEP). **Progress** tab: read the chart of each goal. | Status labels (On track / Below aim / Met / No recent data / No data) match what the chart shows; the dashed aim line is visible. | | |
| C-12 | **Progress alerts** in the sidebar. | Lists goals that are below aim or without recent data, most urgent first. | | |
| C-13 | Learner with a finalized IEP → **Evaluations** → **Write manually**. Complete the summary and narratives, **Save**, **Finalize**. | Finalize refuses while the placeholder text remains; succeeds once complete; becomes read-only. | | |
| C-14 | (Only if AI drafting is enabled.) **Generate with AI…**: read the preview, then generate. | The preview shows no name, code, birth date, phone or email. The draft cites evidence IDs; every statement can be checked. | | |
| C-15 | **Analytics**: change grade and section; click a number. | Charts update; the drill-down list's total equals the number clicked. | | |
| C-16 | **Goal bank**: open a goal, edit it, archive a draft goal. | Changes saved; an edited goal used in an IEP gets a new version. | | |
| C-17 | **Audit log**: filter to your own actions today; open **Details** on one row; **Export CSV**. | Your actions from this session are listed; no passwords, document text or notes appear; the export is itself logged. | | |
| C-18 | A learner profile → **History** tab. | Shows who opened, changed and approved records, across modules. | | |
| C-20 | (After A-07 added the next school year.) **School year** → **Start the new school year**. Untick one learner, set another to repeat the grade, check a Grade 12 learner shows **Graduates**, tick **Keep the same teachers**, **Start**. | The summary counts match; the new year becomes current; a Teacher still sees their learners; last year's IEP is unchanged; the audit log shows one "rollover" row per learner. | | |
| C-19 | Edit learner `UAT-0001` → status **Transferred**. | Learner disappears from the active list and analytics, but the record and history remain. | | |

## B. Teacher (qa.teacher1)

| ID | Steps | Expected result | P/F | Notes |
|---|---|---|---|---|
| T-01 | Sign in. Look at **Home**, then **Learners**. | Home lists your learners with a finalized IEP as "Not logged this week" / "Logged …". Only learners assigned to you this school year are listed. There is no **Add the report** button on their Assessments tab. | | |
| T-02 | In the browser address bar open `/learners/` + the id of a learner **not** in your list (ask the Coordinator for one). | "Learner not found"; nothing about the learner is shown. | | |
| T-03 | On a phone (or a narrow window), from **Home** tap **Log the week** for a learner. Pick a recent activity chip, choose a goal, enter how it went, **Save log**. | One form; large buttons; the right input for the goal (correct/total, trials, minutes…); "Saved: activity and progress…". | | |
| T-04 | Open the learner's **ILAW** and **Progress** tabs. | The activity is there, linked to the chosen goal ("✓ Linked"), and the progress point is on the goal's chart. Home now shows "Logged …". | | |
| T-05 | **Progress** → **Add data point** for a goal; enter a value above the target. | The point appears on the chart; the status updates (e.g. Met). | | |
| T-06 | Try to **Finalize** an IEP or an evaluation of your learner. | No Finalize button (Coordinator only). | | |
| T-07 | Edit a draft evaluation's narrative (there is no Save button). | "Saved hh:mm" appears; reloading keeps the change. | | |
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
| A-07 | **School year** → **+ Add a school year** (dates are filled in) → **Add**; then **Make current**. | The year shows as Current; the home card "Set up the school year" disappears; new learners default to that year. | | |
| A-08 | **System health**. Stop the background worker, upload a report as the Coordinator, wait 5 minutes, **Check again**. | Every line is in plain words; "Background reading" turns red with "probably not running"; no passwords or keys are shown. Start the worker again: it turns green. | | |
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
