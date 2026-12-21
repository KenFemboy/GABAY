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
| Second SNED Coordinator (activates goals the first one writes) | qa.coordinator2@example.test |
| Teacher (odd-numbered learners: QA-0001, QA-0003, …) | qa.teacher1@example.test |
| Teacher (even-numbered learners: QA-0002, QA-0004, …) | qa.teacher2@example.test |
| School Head | qa.head@example.test |

Every tenth learner (QA-0010, QA-0020, …) has no assigned teacher.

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
| C-21 | On **Home**, read **Where your learners are** and **Coming up**; click one step (e.g. **3 · Goals**). Back on Home, click **Add a report**, type part of a learner's name, choose them. | The step counts add up to the number of active learners; the step opens **Learners** already filtered by that step. Coming up shows at most 5 dated items in the next 30 days, or "Nothing in the next 30 days." Choosing a learner opens their **Add a report** page. On a phone both cards come after the to-do cards. | | |
| C-23 | On **Learners**, press **Help** (sidebar; on a phone, in the menu). Then open a learner's IEP and press **Help** again. Follow **All help topics**. | The panel explains the page you are on, its steps and what each status means, with "Words used in GABAY" and "Who to ask". It changes with the page. Esc closes it and the cursor goes back to Help. The Help page lists every topic for your role. | | |
| C-02 | **Learners** → search `QA-001`. Filter Grade 3. Clear filters. Then press **Ctrl+K** and type part of a name. | List narrows as typed; filter works; clearing shows all active learners, those that need you first. Ctrl+K opens the search at the top of any page; Enter opens the learner. | | |
| C-03 | **Add a learner** with a made-up name and code `UAT-0001` in the current school year, then **Save learner**. Try the code `QA-0001` first. | A code that is taken names the learner who has it and links to them. With `UAT-0001` the profile opens; message "Added …". | | |
| C-04 | On the new learner, assign **QA Teacher Santos**. | Teacher appears under "Assigned teachers". | | |
| C-05 | **Assessments** → **Add a report** → **Formal**, date, assessor, then choose `Backend/samples/07_formal_psych_report.pdf` (create samples with `python -m app.scripts.make_ocr_samples`) → **Save and start reading**. Repeat once with 2–3 phone photos. | Photos can be put in order and become one report. Reading starts by itself: the status shows **Reading…**, then **Needs your check** within about a minute (the worker must be running), with the message "A report is ready to check". The tracker moves to **Findings**. | | |
| C-22 | While a report from C-05 is being read, go to **Learners**. Wait up to a minute. Open the **bell** (sidebar, or the top bar on a phone). | The bell shows "1 new"; the panel says "<name>'s report is ready to check" and opens the check screen; the count goes down. **Mark all as read** clears it. A screen reader announces new notifications at most once a minute. | | |
| C-06 | Click **Check what GABAY found**. | One screen: the report on the left, the findings on the right (already found). Only uncertain findings have a "!" with the reason; clicking "See page N" shows that page. | | |
| C-07 | **Fix the text of this page** on page 1, **Save the text**, then **Update the findings**. Edit one finding, remove one (then **Undo**), add one GABAY missed, then **Looks right, approve**. | The banner disappears after updating; Undo brings the removed finding back; approval opens **Choose goals** and the report shows **Done**. Note any finding GABAY missed (see D-007). | | |
| C-08 | **Find goals**. Read the "Strong match" / "Possible match" labels and the "Why:" lines. Click **Accept all strong matches**, then **Undo** in the message; accept them again. Change the wording of one, choose **Not this one** for another. | No scores or percentages are shown as "match"; Undo resets the accepted goals; chosen goals appear under "Chosen goals". | | |
| C-09 | **IEP** tab → **Create IEP**. Fill the plan details and team (no Save button), open each goal with **Edit**, fill the baseline, click **Done**. Remove a goal and **Undo**. Reload the page, then **Finalize**. | "Saved hh:mm" appears after typing; after reload everything is still there; Undo puts the goal back in place; the checklist empties; after finalizing the IEP is read-only. | | |
| C-10 | **Download DOCX** and open it in Word. | The document matches the IEP; no other learner's data. | | |
| C-11 | Open learner `QA-0005` (finalized IEP). **Progress** tab: read the chart of each goal. | Status labels (On track / Falling behind / Met / No recent data / No data) match what the chart shows; the dashed aim line is visible. | | |
| C-12 | **Progress alerts** in the sidebar. | Lists goals that are falling behind or without recent data, most urgent first. | | |
| C-13 | Learner with a finalized IEP → **Evaluations** → **Write manually**. Complete the summary and narratives (no Save button), then **Finalize evaluation**. Then **Download DOCX** and open it in Word. | Each goal shows its records. **Finalize evaluation** stays off until the "Ready to finalize?" list is done, then asks once more; the evaluation becomes read-only. The Word file has the learner's details, the summary, each goal (started / ended / target, rating, what happened), strengths, recommendations, "Finalized <date> by <name>" and signature lines. A draft has no **Download DOCX**. | | |
| C-14 | (Only if AI drafting is enabled.) **Write with AI…**: read the preview, then generate. | The preview shows no name, code, birth date, phone or email. Every AI paragraph is marked "AI draft" and lists the records it uses, so every statement can be checked. | | |
| C-15 | **Analytics**: change grade and section; click a number. | Charts update; the drill-down list's total equals the number clicked. | | |
| C-16 | **Goal bank**: **Write a goal** in its four parts and **Send for review**. Open another goal, edit it, archive a draft goal. | The new goal shows "Waiting for review" and is not suggested until activated. Changes saved; an edited goal used in an IEP gets a new version. | | |
| C-24 | **Goal bank** → **Import from a spreadsheet** → **Download the template**. Open it in Excel, keep one example, add one row with a made-up area and one copy of an existing goal, save as CSV, then choose the file. **Import**, then confirm. | Every row is listed with its goal sentence; the made-up area says "Unknown area …" and the copy says "Already in the goal bank (…)", both **Left out**. Only the good rows are imported, under **Waiting for review**, with "N goals imported. They are waiting for review." The audit log has one entry for the import. | | |
| C-25 | **Goal bank** → **Waiting for review**: open the goal you wrote in C-16. Then sign in as `qa.coordinator2` and open the same tab. | Each goal says "Written by …". On your own goal there is no **Activate**, only "Another Coordinator activates this goal." The second Coordinator sees **Activate**; after it, the goal is Active and its details say "Activated by QA Coordinator Lim". | | |
| C-17 | **Audit log**: filter to your own actions today; open **Details** on one row; **Download CSV**. | Your actions from this session are listed; no passwords, document text or notes appear; the export is itself logged. | | |
| C-18 | A learner profile → **History** tab. | Shows who opened, changed and approved records, across modules. | | |
| C-20 | (After A-07 added the next school year.) **School year** → **Start the new school year**. Untick one learner, set another to repeat the grade, check a Grade 12 learner shows **Graduates**, tick **Keep the same teachers**, **Start**. | The summary counts match; the new year becomes current; a Teacher still sees their learners; last year's IEP is unchanged; the audit log shows one "rollover" row per learner. | | |
| C-19 | Edit learner `UAT-0001` → status **Transferred**. | Learner disappears from the active list and analytics, but the record and history remain. | | |

## B. Teacher (qa.teacher1)

| ID | Steps | Expected result | P/F | Notes |
|---|---|---|---|---|
| T-01 | Sign in. Look at **Home**, then **Learners**. | Home lists your learners with a finalized IEP as "Not logged this week" / "Logged …". Only learners assigned to you this school year are listed. There is no **Add a report** button on their Assessments tab. | | |
| T-02 | In the browser address bar open `/learners/` + the id of a learner **not** in your list (ask the Coordinator for one). | "Learner not found"; nothing about the learner is shown. | | |
| T-03 | On a phone (or a narrow window), from **Home** tap **Log the week** for a learner. Pick a recent activity chip, tick one or more goals, enter how each one went, **Save log**. Repeat in airplane mode, then go back online. | One form; large buttons; the right input for each goal (correct out of, percent, rating, minutes…); "Saved: activity and progress…". Offline: "Not saved yet", and what was typed is still there to save later. | | |
| T-04 | Open the learner's **ILAW** and **Progress** tabs. | The activity is there, linked to the chosen goal ("✓ Linked"), and the progress point is on the goal's chart. Home now shows "Logged …". | | |
| T-10 | After the Coordinator finalizes an IEP for your learner (C-09), open the **bell**. | "<name>'s IEP was finalized", linking to the IEP. A Teacher not assigned to that learner gets nothing. | | |
| T-05 | **Progress** → **Add data point** for a goal; enter a value above the target. | The point appears on the chart; the status updates (e.g. Met). | | |
| T-06 | Try to **Finalize** an IEP or an evaluation of your learner. | No Finalize button (Coordinator only). | | |
| T-07 | Edit a draft evaluation's narrative (there is no Save button). | "Saved hh:mm" appears; reloading keeps the change. | | |
| T-08 | Open **Analytics**. | Numbers cover only your assigned learners. | | |
| T-09 | Look for **Audit log** and **Users** in the sidebar. | Not shown. | | |
| T-11 | **Log the week** for one of your learners: write an activity, tick two goals, **Save as a template**. Open **Log the week** for another learner → **Use a template** → choose it. In the list, rename it, then delete it. | "Saved as a template: …". Using it fills in the activity and ticks that learner's goals with the same skills; a skill the learner's IEP lacks is skipped and the message says so; **Undo** empties it again. Rename and delete work after a question. `qa.teacher2` does not see your templates. | | |

## C. School Head / SNED Focal

| ID | Steps | Expected result | P/F | Notes |
|---|---|---|---|---|
| H-01 | Sign in. **Learners**: open any learner. | All learners visible; no **Edit learner**, no assignment form. | | |
| H-02 | Open an IEP, an evaluation and an assessment. | Can read everything; no edit, finalize or upload buttons. | | |
| H-03 | **Analytics** and **Progress alerts**. | Whole-school numbers; drill-downs work. | | |
| H-04 | Download an IEP DOCX, then a finalized evaluation's **Download DOCX**. | Both download; each download appears in the learner's History. | | |
| H-05 | On **Home**, read **Recently finished** (after C-09 finalized an IEP). | Each row says when and by whom it was finalized and how many goals it has, e.g. "Finalized Jan 9 by … · 3 goals · Version 1"; **Open** shows it read-only. | | |

## D. System Administrator

| ID | Steps | Expected result | P/F | Notes |
|---|---|---|---|---|
| A-01 | Sign in. **Users** → **Add a user** (Teacher) with a made-up email → **Create account**. Copy the password shown, then **Done**. Sign in as that user in a private window. Then open the account again → **Set a new password**. | GABAY shows a 12-character password once, with "Give this to them in person or by phone. It works only until they choose their own." After **Done** it cannot be seen again; the list says "Must choose their own password". The new user sees only **Choose your own password** until they save their own (the rule checklist ticks while typing), then signs in with it. **Set a new password** signs them out and shows a new one-time password. **Type a password instead** still works. | | |
| A-02 | Edit that user: change the role to School Head, then set **Inactive**. | The private window's session ends on the next action; the user cannot sign in. | | |
| A-03 | In a private window, enter a wrong password 6 times for any email. | After 5 failures: "Too many failed sign-in attempts. Try again in 15 minutes." Same message for an email that does not exist. | | |
| A-04 | **Audit log**: set **What** to **Sign-ins**, then **Show results**. | The failed attempts and the throttling are listed with time, and the IP address under **Details**. 5 or more failures in 15 minutes are marked **Unusual**, here and on Home. | | |
| A-05 | Try to open `/learners`. | You land on Home with "You don't have access to that page.": the Admin manages accounts, not learner records. | | |
| A-07 | **School year** → **+ Add a school year** (dates are filled in) → **Add**; then **Make current**. | The year shows as Current; the home card "Set up the school year" disappears; new learners default to that year. | | |
| A-08 | **System health**. Stop the background worker, upload a report as the Coordinator, wait 5 minutes, **Check again**. | Every line is in plain words; "Background reading" turns red with "probably not running"; no passwords or keys are shown. Start the worker again: it turns green. | | |
| A-09 | **School year** → **Checking new goals**: untick **A second Coordinator activates new goals**, read the question, **Turn it off**. Sign in as the Coordinator and open the Goal bank. Then tick it again. | The question explains when to do this. The Goal bank shows "Goals are activated without a second check…", and the Coordinator can activate their own goal. The audit log shows the change, with the old and new value. | | |
| A-10 | **Audit log**: set **What** to **Records opened**, then **Show results**; open **Details** on one row; **Download CSV**. | Rows about learners say "a learner (ID …)", never a name or learner code; the CSV's **learner** column says the same. (The Coordinator's audit log, C-17, shows names.) | | |
| A-06 | Run a backup and a restore test (`docs/BACKUP_PROCEDURE.md` §2 and §4). | Backup files created; restore test prints `checksum OK` and `audit trigger = 2`. | | |

## E. Privacy and data protection (any role, with the DPO if possible)

| ID | Steps | Expected result | P/F | Notes |
|---|---|---|---|---|
| P-01 | Read `docs/PRIVACY_NOTICE.md` and `docs/RETENTION_POLICY.md`. | The DPO agrees with them or lists changes; the **[to confirm]** items are decided. | | |
| P-02 | Close every GABAY tab while signed in, then reopen GABAY. | You must sign in again (the session ends with the last tab). | | |
| P-04 | While signed in, open a learner in a new tab (Ctrl+click). Then **Sign out** in one tab. | The new tab opens signed in. After signing out, every open GABAY tab shows the sign-in page. | | |
| P-05 | Sign in as the same user in two browsers (or a normal and a private window). In one, **Change password**. Then click something in the other. | The first stays signed in, on Home, with "Password changed. You're still signed in on this device; other devices are signed out." The second goes to the sign-in page; the new password works there and the old one doesn't. | | |
| P-06 | As a Teacher on a phone, **Log the week** in airplane mode so the log is "Not saved yet" (T-03). Go back online, **Sign out** and choose **Delete**. Sign in again and open **Log the week** for that learner. Repeat with **Keep**, then once more and press Esc. | **Sign out** first asks "Keep 1 unsaved log on this device?" with **Delete** highlighted. After Delete the form is empty; after Keep the typed log is back. Esc closes the question and you stay signed in. | | |
| P-03 | Leave GABAY idle past the session length (60 minutes by default) and click something. | A warning appears 2 minutes before the end, with **Stay signed in**. Without an answer: "Your session has expired. Please sign in again." | | |

---

## Session record

| Date | Tester (name, role) | Scenarios run | Passed | Failed | Defects logged |
|---|---|---|---|---|---|
| | | | | | |
