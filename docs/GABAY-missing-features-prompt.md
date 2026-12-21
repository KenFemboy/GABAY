# Prompt: add the features GABAY doesn't have yet

Paste everything below the line into Claude Code, opened at the root of the `KenFemboy/GABAY` repo. It was written against commit `8515181` (Dec 21, 2026).

---

You are working on GABAY, an IEP decision-support web app: React 19 + Vite + Tailwind 4 in `Frontend/`, and FastAPI + PostgreSQL + Alembic in `Backend/`. The December 2026 mockup phases are done. This task adds the features that were left out of them, either because the data or the backend for them didn't exist yet, or because `docs/KNOWN_LIMITATIONS.txt` lists them as gaps.

## Before you start

- Read `docs/FRONTEND_DESIGN_GUIDE.txt`, `docs/KNOWN_LIMITATIONS.txt` (section "DECEMBER 2026 MOCKUPS") and `Frontend/src/index.css` (Stage 17 tokens).
- The mockups were removed from the tree, but they are still in git history. Read one with `git show 8a8b5b5:design/mockups/<File>.dc.html`. Where a phase below names a mockup, follow its layout and words.

## Ground rules

- Frontend paths are relative to `Frontend/src/`; backend paths to `Backend/app/`.
- Follow the design guide over any mockup. Keep the existing rules: the School Head never approves anything, only the Coordinator uploads reports, AI only suggests, and similarity scores are never shown.
- Use token classes only, never raw Tailwind palette colors. Reuse `shared/components/*` (TodoCard, StatusChip, ConfirmDialog, Alert, SaveIndicator, EmptyState) and `shared/forms/*`.
- Every new user-facing string goes in `shared/i18n/en.js` and `shared/i18n/fil.js` (Filipino as an English copy marked `// TODO review`), read with `useT()`.
- Accessibility as in guide section 11: real buttons and links, linked labels, icon + word on every status, 44 px targets (48 px for primary buttons on phones), 16 px inputs, `aria-live` for anything that updates by itself.
- Backend: an Alembic migration for every schema change, pytest coverage, audit logging for anything that changes data or touches learner records, and role checks on the server (the frontend only hides things). Keep existing responses backwards compatible.
- Don't add new dependencies unless a phase allows it.
- Work phase by phase. For each phase:
  1. Make the change.
  2. Add or update tests (Vitest + Testing Library; pytest; update the Playwright e2e tests if a flow changes).
  3. Run `cd Frontend && npm run lint && npm test && npm run build` and `cd Backend && pytest`.
  4. Update `docs/KNOWN_LIMITATIONS.txt` (remove what's fixed, add anything new) and, where staff steps change, `docs/qa/UAT_SCRIPTS.md`.
  5. Commit as `feat(missing): phase N <name>`.
- Stop and ask me before any phase whose design isn't settled by these notes.

## Phases, in order of value

### Phase 1: Small fixes from the known-limitations list
- **Password rule on the server.** "Has a number" is only checked in the browser. Enforce it in `routers/auth.py` (change password) and in user create/reset, with the same message as the frontend.
- **Confirm dialogs.** Replace every remaining `window.confirm` with `shared/components/ConfirmDialog`. Check `GoalRecommendationsPage.jsx`, `SchoolYearPage.jsx`, `RolloverPage.jsx`, `GoalDetail.jsx`, `ReviewScreen.jsx`, `ProgressTab.jsx`, `AssessmentsTab.jsx`, `IlawEntryCard.jsx`, `StatusControl.jsx` and `IepBuilderPage.jsx`. When you're done, `grep -rn "window.confirm" Frontend/src` should find nothing.
- **Audit log dates.** The From/To filters use UTC days, but the headings use local time. Make the filters use Asia/Manila days (the school's time zone, from config), so an entry before 8 AM lands on the right day. Add a pytest for 7:30 AM local.
- **"Used N times" in the goal bank** counts accepted suggestions too. Add a `used_in_ieps` count (goals copied into any IEP) and show "used in N IEPs".

### Phase 2: Coordinator home: quick actions, "Where your learners are", "Coming up" (mockup `Main.dc.html` in `8a8b5b5`)
- Add "+ Add a learner" and "+ Add a report" buttons under the greeting. "+ Add a report" opens a small learner picker, using the existing learner search, then goes to that learner's add-a-report page.
- Add a **"Where your learners are"** card: the number of active learners at each of the 5 steps, as labelled bars, each linking to the learner list filtered by that step. Compute it on the server with the batch journey rules from the learner-list phase (fixed number of queries) and add it to `GET /api/home` for the Coordinator.
- Add a **"Coming up"** card: the next 5 dated items in the next 30 days. These are annual reviews (`iep.annual_review_date`), IEP goal review dates (`iep_goals.review_dates`) and the school year's end date. Each item has a date badge, what's due and the learner's name, and links to the learner. Show "Nothing in the next 30 days" when the list is empty.
- On phones these two cards come after the to-do cards.

### Phase 3: "Recently finished" details for the School Head
`GET /api/home` doesn't send dates, who finalized, or goal counts. Add `finalized_at`, `finalized_by_name` and `goal_count` to the `recent_ieps` and `recent_evaluations` items, then show "Finalized Jan 9 by Maria Reyes · 4 goals" under each row in `features/home/RecentlyFinished.jsx`.

### Phase 4: Notifications (the bell)
- **Backend:**
  - Add a `notifications` table (id, user_id, kind, learner_id nullable, link, created_at, read_at), with `GET /api/notifications` (newest first, paged, unread count) and `POST /api/notifications/read` (ids, or all).
  - Create notifications where these events happen:
    - a report the user uploaded has finished reading or failed
    - an IEP was finalized (School Head and the learner's teachers)
    - a goal started falling behind (Coordinator and the learner's teachers, at most once a week per goal)
    - an annual review is due in 14 days (Coordinator)
    - an account the Administrator created has never signed in after 7 days (Administrator)
  - Only notify users who can open the linked record. Delete notifications older than 90 days.
- **Frontend:**
  - Put a bell button in the sidebar footer above the user chip, and in the phone top bar. It shows an unread count with a text label ("3 new"), polls every 60 seconds and pauses while the tab is hidden.
  - The button opens a panel with plain sentences ("Andrea M.'s report is ready to check"), each linking to its record, plus "Mark all as read".
  - Announce new items through an `aria-live="polite"` region, at most once a minute.
  - No email or push notifications.

### Phase 5: Help
- Add a "Help" button to the sidebar footer and the phone menu. It opens a side panel with short help for the current page: what this page is for, the 2–4 steps on it, and what each status means. Key the help content by route and keep it in i18n files, with no external links.
- Include "Words used in GABAY", built from the existing `Term` definitions, and "Who to ask": the System Administrator for accounts, the SNED Coordinator for learners and IEPs.
- Add a `/help` page that lists all help topics, for people who want to read everything.

### Phase 6: One-time passwords and first sign-in
- "Create account" and "Set a new password" generate a random 12-character password on the server instead of the Administrator typing one. It's shown **once**, with a Copy button and the text "Give this to them in person or by phone. It works only until they choose their own." Keep a "Type a password instead" option.
- Add `must_change_password` to users, with a migration; it's set when the server generates the password. On sign-in, a user with the flag can only reach a "Choose your own password" screen until they change it. That screen uses the existing rule checklist.
- The "accounts waiting" card on Administrator home explains this flow.

### Phase 7: Stay signed in after changing your password
Today, changing your password signs you out everywhere, through `token_version`. Keep signing out other devices, but have `change_password` return a new token for the current device so the user stays signed in there. Show "Password changed. You're still signed in on this device; other devices are signed out." Add a test that the old token is refused and the new one works.

### Phase 8: Year-end evaluation as a Word document
- Add `GET /api/evaluations/{id}/document`, which builds a DOCX of a **finalized** evaluation with `python-docx` (already a dependency), mirroring how `routers/iep.py` builds the IEP document. It covers:
  - learner details, school year
  - the overall summary
  - each goal: statement, started / ended / target, rating, narrative
  - strengths, recommendations
  - "Finalized <date> by <name>", plus signature lines
- AI-drafted paragraphs are not marked in the document, because they were checked before finalizing.
- Add a "Download DOCX" button on finalized evaluations, for the Coordinator, the School Head and the learner's teachers. Audit-log every download.

### Phase 9: Import goals from a spreadsheet
- In the Goal bank, add "Import from a spreadsheet" for the Coordinator. It accepts **CSV only** (no new dependency) with columns `area, skill, condition, behavior, criterion, time_frame, measured_by, target, unit, grades`. Link a downloadable template CSV with two example rows.
- Show a preview table before importing: one row per goal, the joined goal sentence, and an error message for each bad row (unknown area/skill, missing part, target not a number, a duplicate of an existing goal). Import only the good rows, after a confirm step.
- Imported goals are always **Waiting for review**; never make them Active automatically. The whole import is one audit entry with the row count. The limit is 500 rows per file.

### Phase 10: A real second-person review for new goals
- Record who wrote each goal (`created_by`) and who activated it (`reviewed_by`). By default, the person who wrote a goal can't activate it. The server answers "Ask another Coordinator to review this goal."
- Add a setting `GOAL_REVIEW_SECOND_PERSON` (default on). When a school has only one Coordinator, an Administrator can turn it off on the School year/settings page; this is audit-logged. While it's off, the Goal bank shows a quiet note that goals are activated without a second check.
- The "Waiting for review" tab shows "Written by <name>" on each goal and an "Activate" button only to people allowed to activate.

### Phase 11: Activity templates in Log the week (mockup `ILAW.dc.html` in `8a8b5b5`)
- Teachers can save the current activity as a template (title, description, and the goal skills it usually works on). Add a "Use a template" button next to "Same as last week", which opens a list of the teacher's templates. Choosing one fills the form and ticks the matching goals of this learner's IEP; skills that aren't in the IEP are skipped.
- Templates are per teacher, max 30, and can be renamed and deleted from the list. Add a table + CRUD endpoints, owner-only.

### Phase 12: Privacy fixes
- **Administrator and learner names.** The audit log shows the Administrator learner names, but learner pages are closed to that role. For `system_admin`, show "a learner (ID 142)" instead of the name, both in `GET /api/audit-logs` and in the CSV. Coordinators keep seeing names.
- **Drafts on shared phones.** Unsaved quick logs stay in the browser after sign-out. On sign-out, if any drafts exist, ask through ConfirmDialog: "Keep 2 unsaved logs on this device? Choose Delete on a shared phone." The default button is "Delete".

### Phase 13: Goal bank filters on the server
The goal bank page loads every goal and filters them in the browser. Move search, area, skill, grades, measured-by and status filtering to `GET /api/goals`, with paging (50 per page) and the counts for the area pills and status tabs in the same response. The page stays the same for the user. Add a pytest with 2,000 goals that checks the query count.

### Phase 14 (optional, ask me first): Voice notes
Add a microphone button next to "Note (optional)" in Log the week, for dictation with the browser's Web Speech API (`en-PH` or `fil-PH`, following the language setting). Show it only where the browser supports it. Before first use, show: "Your browser may send the recording to its maker (for example Google) to turn it into text. Don't dictate names." **Ask me before building this phase**, because of that privacy trade-off.

### Not for you
`fil.js` holds about 590 English copies marked `// TODO review`. Don't machine-translate them. Instead, write `docs/i18n/fil-review.csv` (key, English, current Filipino, screen) so a Filipino speaker can fill it in, plus a small script that merges the filled CSV back into `fil.js`.

## When you finish
Reply with:
1. a table of phases: done / skipped / partly done, with the reason
2. new tables, endpoints and settings
3. changes to `docs/KNOWN_LIMITATIONS.txt`
4. anything you need me to decide (including Phase 14)
