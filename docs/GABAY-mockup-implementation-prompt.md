# Prompt: update GABAY's screens to match the December 2026 mockups

Paste everything below the line into Claude Code, opened at the root of the `KenFemboy/GABAY` repo. Before you start, unzip `gabay-mockups.zip` at the repo root so the mockup files are at `design/mockups/`.

---

You are working on GABAY, an IEP decision-support web app: React 19 + Vite + Tailwind 4 in `Frontend/`, and FastAPI + PostgreSQL in `Backend/`. Your job is to bring the existing screens in line with a new set of screen mockups. Change only what the mockups add. Don't rebuild anything that already works.

## Sources of truth, in order

1. **`docs/FRONTEND_DESIGN_GUIDE.txt`** is the final authority on words, statuses, roles and rules. It covers the 6 user steps, the three statuses (Reading… / Needs your check / Done) and "Strong match / Possible match". It also records two decisions: the School Head has no approval step, and only the Coordinator uploads reports. If a mockup disagrees with the guide, follow the guide and tell me what you skipped.
2. **`Frontend/src/index.css`** holds the Stage 17 design tokens (`ink`, `muted`, `ground`, `line`, `primary`, `amber-*`, `info`, `danger`, `radius-card`, `radius-control`). Use token classes only. Never add raw Tailwind palette colors (`slate-*`, `gray-*`, `indigo-*`, `blue-*`, …).
3. **`design/mockups/*.dc.html`** are the target screens. Each file is plain HTML with inline styles; read the markup for layout, copy and behavior. Their hex colors already match the tokens (for example `#0e6b5c` = `primary`, `#1b2421` = `ink`, `#5b6763` = `muted`, `#fdf1de`/`#8a4f05` = amber chip). Ignore the `support.js` script tag, the `<x-dc>` wrapper and the `data-props` script, which are mockup plumbing. Names and numbers in them are sample data.

## Ground rules

- Frontend paths below are relative to `Frontend/src/`; backend paths to `Backend/app/`.
- Read the design guide and the relevant mockup before you touch a screen.
- Reuse shared pieces first: `shared/components/*` (StatusChip, StepTracker, TodoCard, SaveIndicator, Term, EmptyState, Alert, MobileBottomNav, Sidebar), `shared/forms/*`, `shared/hooks/useAutosave.js`, `shared/status.js`.
- Every new user-facing string goes in `shared/i18n/en.js` **and** `shared/i18n/fil.js` and is read with `useT()`. Mark new Filipino strings with a `// TODO review` comment; they are drafts.
- Accessibility follows guide section 11:
  - real `<button>`/`<a>` elements
  - labels linked with `htmlFor`/`id`
  - icon + word on every status
  - tap targets of 44 px or more (48 px for primary buttons on phones)
  - inputs at 16 px or more
  - `aria-live` on save state
  - nothing that depends on color alone
- Don't change OCR, extraction, matching, embeddings or AI evaluation logic. Don't show similarity scores anywhere.
- **Backend changes only where a phase says so.** Each one needs an Alembic migration if the schema changes, pytest coverage, and must stay backwards compatible with the current frontend.
- Work phase by phase. For each phase:
  1. Make the change.
  2. Add or update tests (Vitest + Testing Library; pytest for backend).
  3. Run `cd Frontend && npm run lint && npm test && npm run build`, and `cd Backend && pytest` if the backend changed.
  4. Commit with a message like `ui(mockups): phase 2 quick log`.
- Stop and ask me if a phase needs a decision these notes don't cover.

## Phases

### Phase 1: Finish the Stage 17 token migration (all mockups)
These files still use raw palette classes. Replace them with tokens, keeping layouts unchanged:
- `features/matching/GoalRecommendationsPage.jsx`, `features/iep/IepBuilderPage.jsx`, `features/iep/IepGoalCard.jsx`, `features/iep/IepTab.jsx`
- `features/audit/AuditPage.jsx`, `features/analytics/AnalyticsPage.jsx`, `features/analytics/DrilldownPage.jsx`, `shared/charts/AnalyticsCharts.jsx`, `shared/charts/ProgressChart.jsx`
- `features/goals/GoalBankPage.jsx`, `features/goals/GoalDetail.jsx`, `features/goals/TaxonomyPanel.jsx`
- `features/learners/LearnerProfilePage.jsx`, `features/learners/LearnersPage.jsx`, `features/learners/AssignmentsPanel.jsx`
- `features/ilaw/IlawEntryCard.jsx`, `features/evaluations/EvaluationEditor.jsx`, `features/evaluations/AiPreviewDialog.jsx`
- `features/assessments/AssessmentsTab.jsx`, `features/assessments/DocumentUpload.jsx`, `features/progress/Timeline.jsx`, `features/progress/ProgressTab.jsx`, `features/progress/AttentionList.jsx`
- `shared/components/HistoryPanel.jsx`, `features/users/UsersPage.jsx`, `features/auth/LoginPage.jsx`

Chart marks keep the guide's section 8.4 chart colors. Once nothing uses the Stage 16 alias tokens at the bottom of `index.css`, remove them.
**Done when** `grep -rE "(slate|gray|indigo|blue|red|green|amber)-[0-9]{3}" Frontend/src --include=*.jsx` finds only chart-mark code, and the screens look the same apart from color.

### Phase 2: Log the week (`ILAW.dc.html` → `features/quicklog/QuickLogPage.jsx`)
- Let the teacher tick **more than one goal** (checkbox cards, not radios), with suggested goals first, labelled Strong/Possible match.
- One Save still creates one ILAW activity. It confirms a link to each ticked goal and adds one progress record per ticked goal. Use the existing `POST ilaw` + `POST progress` APIs.
- The "How did it go?" input follows each goal's measurement type, with one block per ticked goal:
  - count: a −/+ stepper showing "7 of 10", plus a number input for keyboard users
  - rating: four 48 px buttons (1–4) with end labels "Not yet" / "Did it alone"
  - yes/no: a toggle
- Add a "Same as last week" button next to the existing recent-title chips. It copies the last entry's title, description and goals.
- **Offline tolerance:** keep the unsaved form in `localStorage` per learner and teacher, and restore it on return. If a save fails, show "Not saved yet. Try again" and keep the text. Clear the draft only after a successful save.
- Use "Log the week" as the title and "Save log" for the button (guide section 3).
**Done when** tests cover multi-goal save, draft restore after reload, and a failed save that keeps the input.

### Phase 3: Teacher home and goal progress on phone (`TeacherHome.dc.html`, `GoalProgress.dc.html`)
- Teacher home (`features/home/HomePage.jsx`, teacher branch):
  - "Week of <date>" under the greeting
  - one full-width primary "Log the week" button
  - a learner card for each learner, showing "Not logged this week" or "Logged <day>"
  - an offline banner when `navigator.onLine` is false and drafts are waiting
- Goal progress (`features/progress/ProgressTab.jsx` + `shared/charts/ProgressChart.jsx`):
  - three tiles: Started at / Now / Target
  - a dashed target line on the chart, plus the "On track / Falling behind" status chip
  - a "Recent records" list
  - a full-width "Log progress for this goal" button that opens the quick log with that goal pre-ticked (`?goal=<id>`)

### Phase 4: Learner list (`LearnerList.dc.html` → `features/learners/LearnersPage.jsx`) — includes a backend change
- Columns: Learner (initials, name, code), Grade and section, Adviser, **Where they are** (5 small segments + step name), Status chip, **Next step** (one button or "Nothing to do").
- Default sort is "Needs my action"; add filters for grade, adviser, step and status. Search covers name or code.
- **Backend:** `GET /api/learners` doesn't return the journey step yet. Add an optional `journey` field to each item (current step key, state, next action), computed with the same rules as `/api/learners/{id}/summary`. Avoid N+1 queries and add pytest coverage. Keep the old fields.
- Wide tables scroll inside their own box. On phones, rows become cards.

### Phase 5: Add a learner (`LearnerForm.dc.html` → `features/learners/LearnerForm.jsx`)
- Two sections, "About the learner" and "School details", plus teachers shown as removable chips (reuse `AssignmentsPanel` logic).
- On a duplicate learner code (the backend's `learner_code_taken` conflict from `learner_service.py`), show an inline error under the field: "Code X already belongs to <name>. Open their profile", with a link. The conflict doesn't include the existing learner yet, so add their id and name to that error body (backend, with a pytest).
- Add an "After you save" side note and the footer text "1 thing to fix before saving".

### Phase 6: Add a report (`AddAssessment.dc.html` → `features/assessments/AssessmentForm.jsx` + `DocumentUpload.jsx`) — includes a backend change
- One screen: type as two radio cards (Informal / Formal), date, assessed by, notes, and a drag-and-drop zone with "Choose files" and **"Take photos"** (`<input accept="image/*" capture="environment" multiple>`).
- **Several photos become one report.** `Document` is one-per-assessment (`assessments.id` is unique on `documents`). Add `POST /api/assessments/{id}/pages`, which accepts 1–30 images in order and merges them into one PDF with PyMuPDF (already a dependency) before storing. It keeps the same validation, checksum and storage path as a single upload. The UI shows a page list with drag-to-reorder (plus Move up/down buttons for keyboard users), per-page upload progress, and Remove.
- "Save and start reading" starts reading on save (already the rule). Add a "What happens next" side note.

### Phase 7: Sign in, change password, session warning (`SignIn.dc.html`, `ChangePassword.dc.html`)
- Login (`features/auth/LoginPage.jsx` + `layouts/AuthLayout.jsx`):
  - split layout: a primary-color panel with three plain promises, and a sign-in card
  - an EN/FIL toggle
  - a show-password button
  - keep the existing session-expired notice, worded "Your draft was saved"
  - the line "There is no sign-up page: accounts are made for you"
- Change password: a live rule checklist (minimum length from the existing `MIN_LENGTH`, has a number, differs from the current password) and an inline "passwords don't match yet" message.
- **Session warning:** read `exp` from the JWT on the client. Two minutes before it, show a polite banner: "You'll be signed out in 2 minutes. Anything you typed is saved." There's no refresh endpoint today, so add `POST /api/auth/refresh`, which returns a new short-lived token for a valid unexpired token (with tests, audit-logged), and wire "Stay signed in" to it. If you'd rather not add the endpoint, show the warning with a "Save and sign in again" action and tell me.

### Phase 8: Administrator (`AdminUsers.dc.html` → `features/home/HomePage.jsx` admin cards + `features/users/UsersPage.jsx` + `UserForm.jsx`; `AuditLog.dc.html` → `features/audit/AuditPage.jsx`)
- Admin home: four to-do cards from `home_service.admin_cards`. These are accounts waiting (users with no `last_login_at`), teachers not assigned, unusual sign-ins, and system health. Each has one button.
- Users: a table with name/email, role, status chip (Active / Waiting = never signed in / Inactive) and last sign-in. "Add a user" is a side panel with **role radio cards that describe each role in plain words**. Note that the System Administrator never sees learner records.
- Audit log:
  - entries grouped by day under "Today · Monday, January 12" headings, as plain sentences (extend `features/audit/format.js`)
  - a category chip on each entry
  - before/after boxes for changes
  - the matching version on GABAY-suggestion entries
  - an "Unusual" chip for 5 or more failed sign-ins on one account within 15 minutes
  - "Show 50 more" paging and the existing CSV download
  - the text "Entries can't be edited or deleted"

### Phase 9: Goal bank (`GoalBank.dc.html` → `features/goals/GoalBankPage.jsx`, `GoalForm.jsx`)
- Area filter as pill buttons with counts (`aria-pressed`), and status tabs: Active / **Waiting for review** (the `draft` status) / Archived.
- Goal cards show the area and skill, the goal text, "Measured by · grade band · used in N IEPs", a status chip, and Edit.
- **Write a goal** as four fields: condition, "the learner will…", criterion, time frame. A live preview sentence shows a highlighted placeholder for any missing part. Save the composed sentence to the existing goal-statement field and keep the other fields as they are; don't change the goal schema. The button reads "Send for review", and the note under it says a second person checks new goals.

### Phase 10: Year-end evaluation (`Evaluation.dc.html` → `features/evaluations/EvaluationEditor.jsx`)
- A focus layout (`layouts/FocusLayout.jsx`) with a header showing Draft + SaveIndicator. "Finalize evaluation" stays disabled, with the reason written under it, until the checklist is complete.
- Each goal section shows:
  - Started / Ended / Target tiles
  - the narrative
  - **evidence chips** built from each goal's `evidence_ids` in the evaluation content (date + value of each record)
- A goal with no evidence shows "No progress was logged for this goal…, so GABAY didn't write anything" and an empty text box. It counts as a checklist item.
- The side panel has a "Ready to finalize?" checklist and a "Write with AI" card. When `EVALUATION_AI_ENABLED` is false, the card says AI is off until checked for accuracy. When it's on, keep the existing preview dialog, and mark every AI paragraph "AI draft – check before finalizing".
- Replace `window.confirm` with an accessible confirm dialog.

### Phase 11: Shell details (`Main.dc.html`, `CoordPhone.dc.html`, `LearnerPhone.dc.html`, `SchoolHead.dc.html`)
- In `layouts/AppShell.jsx`, add a header search: "Search a learner by name or code", opened with **Ctrl+K / ⌘K**. Results come from `GET /api/learners?search=`, with keyboard navigation and Esc to close. Make sure the shortcut doesn't fire while typing in an input.
- `StepTracker` on phones (under 640 px): 5 round icons joined by lines, then the line "Step 3 of 5 · Goals · needs your check", then a full-width Continue button. Keep `aria-current="step"`.
- Coordinator to-do cards on phones: full-width 48 px buttons. The bottom bar keeps the `mobile: true` items from `app/navigation.js`.
- School Head home: confirm there are no approve buttons anywhere, and add a "Recently finished" list (finalized IEPs and evaluations, each with Open) if it's missing.
- Out of scope: the notification bell in `Main.dc.html` (there's no backend for it). Mention it in your final summary as a follow-up.

## When you finish
Reply with:
1. a table of phases: done / skipped / partly done, with the reason
2. every place you followed the guide over a mockup
3. backend endpoints or migrations you added
4. strings added to `fil.js` that need a Filipino speaker's review
5. anything you need me to decide
