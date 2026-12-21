// Filipino strings. Every entry is an ENGLISH COPY marked TODO: a human translator replaces
// the text and removes the TODO. Do not machine-translate (Stage 17 decision, 2026-12-01).
// Keys missing here fall back to English (translate.js).
const fil = {
  'nav.home': 'Home', // TODO translate
  'nav.learners': 'Learners', // TODO translate
  'nav.goals': 'Goal bank', // TODO translate
  'nav.alerts': 'Progress alerts', // TODO translate
  'nav.analytics': 'Analytics', // TODO translate
  'nav.audit': 'Audit log', // TODO translate
  'nav.users': 'Users', // TODO translate
  'header.changePassword': 'Change password', // TODO translate
  'header.signOut': 'Sign out', // TODO translate
  'signOut.drafts.title.one': 'Keep 1 unsaved log on this device?', // TODO review
  'signOut.drafts.title.other': 'Keep {count} unsaved logs on this device?', // TODO review
  'signOut.drafts.text': 'Choose Delete on a shared phone. Kept logs wait here for you to save them after you sign in again.', // TODO review
  'signOut.drafts.delete': 'Delete', // TODO review
  'signOut.drafts.keep': 'Keep', // TODO review
  'lang.label': 'Language', // TODO translate
  'lang.en': 'EN', // TODO translate
  'lang.fil': 'FIL', // TODO translate
  'api.connected': 'Connected', // TODO translate
  'api.degraded': 'Some services are slow', // TODO translate
  'api.unavailable': 'Cannot reach the server', // TODO translate
  'api.checking': 'Checking…', // TODO translate
  'search.label': 'Search a learner by name or code', // TODO review
  'search.results': 'Learners found', // TODO review
  'search.searching': 'Searching…', // TODO review
  'search.none': 'No learner matches “{term}”.', // TODO review
  'search.found.one': '1 learner found', // TODO review
  'search.found.other': '{count} learners found', // TODO review
  'search.more.one': '1 more. Type more letters to narrow the list.', // TODO review
  'search.more.other': '{count} more. Type more letters to narrow the list.', // TODO review

  'status.reading': 'Reading…', // TODO translate
  'status.check': 'Needs your check', // TODO translate
  'status.done': 'Done', // TODO translate
  'status.not_started': 'Not started', // TODO translate
  'status.failedHelp': 'We could not read this file. Try again, or upload a clearer copy or a PDF.', // TODO translate

  'tracker.label': 'Learner progress through the IEP steps', // TODO translate
  'tracker.step.report': 'Report', // TODO translate
  'tracker.step.findings': 'Findings', // TODO translate
  'tracker.step.goals': 'Goals', // TODO translate
  'tracker.step.iep': 'IEP', // TODO translate
  'tracker.step.tracking': 'Tracking', // TODO translate
  'tracker.state.not_started': 'Not yet', // TODO translate
  'tracker.state.in_progress': 'In progress', // TODO translate
  'tracker.state.needs_check': 'Needs your check', // TODO translate
  'tracker.state.done': 'Done', // TODO translate
  'tracker.continue': 'Continue: {step}', // TODO translate
  'tracker.allDone': 'All steps are done. Keep logging progress every week.', // TODO translate
  'tracker.stepOf': 'Step {number} of {total}', // TODO review

  'home.greeting': 'Hello, {name}', // TODO translate
  'home.schoolYear': 'School year {year}', // TODO translate
  'home.allClear': 'Nothing needs your attention right now.', // TODO translate
  'home.everythingElse': 'Everything else', // TODO translate
  'home.overview': 'School overview', // TODO translate
  'home.viewOnly': 'Everything here is view only.', // TODO review
  'home.recent.title': 'Recently finished', // TODO review
  'home.recent.when': 'In the last 30 days', // TODO review
  'home.recent.none': 'No IEP or evaluation was finalized in the last 30 days.', // TODO review
  'home.recent.recent_ieps': 'IEP for {name}', // TODO review
  'home.recent.recent_evaluations': 'Year-end evaluation for {name}', // TODO review
  'home.recent.recent_ieps.open': 'Open the IEP for {name}', // TODO review
  'home.recent.recent_evaluations.open': 'Open the year-end evaluation for {name}', // TODO review
  'home.recent.version': 'Version {number}', // TODO review
  'home.recent.finalized': 'Finalized {date} by {name}', // TODO review
  'home.recent.finalizedOn': 'Finalized {date}', // TODO review
  'home.recent.goals.one': '1 goal', // TODO review
  'home.recent.goals.other': '{count} goals', // TODO review
  'home.recent.open': 'Open', // TODO review
  'home.recent.more.one': '1 more in the last 30 days', // TODO review
  'home.recent.more.other': '{count} more in the last 30 days', // TODO review
  'home.myLearners': 'My learners this week', // TODO translate
  'home.loading': 'Loading your to-do list…', // TODO translate
  'home.weekOf': 'Week of {date}', // TODO review
  'home.notLogged': '{open} of {total} not logged this week', // TODO review
  'home.startsWith': 'Starts with {name}', // TODO review
  'home.log': 'Log', // TODO review
  'home.logLearner': 'Log the week for {name}', // TODO review
  'home.view': 'View', // TODO review
  'home.viewLearner': 'View the progress of {name}', // TODO review
  'home.draftWaiting': 'A log is waiting to be saved', // TODO review
  'home.offline': 'You are offline.', // TODO review
  'home.offlineDrafts.one': '1 log is kept on this device. Open it and press “Save log” when you are back online.', // TODO review
  'home.offlineDrafts.other': '{count} logs are kept on this device. Open each one and press “Save log” when you are back online.', // TODO review

  'home.card.reports_to_check.one': '1 report needs your check', // TODO translate
  'home.card.reports_to_check.other': '{count} reports need your check', // TODO translate
  'home.card.reports_to_check.action': 'Check findings', // TODO translate
  'home.card.reports_reading.one': '1 report is being read', // TODO translate
  'home.card.reports_reading.other': '{count} reports are being read', // TODO translate
  'home.card.reports_reading.action': 'We will let you know', // TODO translate
  'home.card.goals_to_choose.one': '1 learner needs goals chosen', // TODO translate
  'home.card.goals_to_choose.other': '{count} learners need goals chosen', // TODO translate
  'home.card.goals_to_choose.action': 'Choose goals', // TODO translate
  'home.card.iep_drafts.one': '1 IEP draft is not finished', // TODO translate
  'home.card.iep_drafts.other': '{count} IEP drafts are not finished', // TODO translate
  'home.card.iep_drafts.action': 'Continue the IEP', // TODO translate
  'home.card.goals_behind.one': '1 goal is falling behind', // TODO translate
  'home.card.goals_behind.other': '{count} goals are falling behind', // TODO translate
  'home.card.goals_behind.action': 'See alerts', // TODO translate
  'home.card.reviews_due.one': '1 annual review is due in 30 days', // TODO translate
  'home.card.reviews_due.other': '{count} annual reviews are due in 30 days', // TODO translate
  'home.card.reviews_due.action': 'See learners', // TODO translate
  'home.pick.title': 'Add a report for which learner?', // TODO review
  'home.pick.hint': 'Type at least 2 letters of the name or the learner code, then choose the learner.', // TODO review
  'home.pick.label': 'Learner name or code', // TODO review
  'home.steps.title': 'Where your learners are', // TODO review
  'home.steps.total.one': '1 active learner', // TODO review
  'home.steps.total.other': '{count} active learners', // TODO review
  'home.steps.row.one': '{step}: 1 learner', // TODO review
  'home.steps.row.other': '{step}: {count} learners', // TODO review
  'home.steps.all': 'See all learners', // TODO review
  'home.coming.title': 'Coming up', // TODO review
  'home.coming.none': 'Nothing in the next 30 days.', // TODO review
  'home.coming.annual_review': 'IEP review: {name}', // TODO review
  'home.coming.goal_review': 'Progress check: {name}', // TODO review
  'home.coming.year_end': 'School year {name} ends', // TODO review
  'home.coming.today': 'Today', // TODO review
  'home.coming.tomorrow': 'Tomorrow', // TODO review
  'home.coming.inDays': 'In {count} days', // TODO review
  'home.coming.goals.one': '1 goal', // TODO review
  'home.coming.goals.other': '{count} goals', // TODO review
  'home.card.log_week.one': 'Not logged this week', // TODO translate
  'home.card.log_week.action': 'Log the week', // TODO translate
  'home.card.logged_week.one': 'Logged {date}', // TODO translate
  'home.card.logged_week.action': 'Open', // TODO translate
  'home.needYou.one': '1 thing needs you today.', // TODO review
  'home.needYou.other': '{count} things need you today.', // TODO review
  'home.card.accounts_waiting.one': '1 account waiting', // TODO review
  'home.card.accounts_waiting.other': '{count} accounts waiting', // TODO review
  'home.card.accounts_waiting.why': 'They have never signed in. They sign in with the one-time password you gave them, then choose their own. If they lost it, open the account and set a new password.', // TODO review
  'home.card.accounts_waiting.action': 'Review accounts', // TODO review
  'home.card.teachers_unassigned.why': 'They have no learners this school year, so their home is empty. The SNED Coordinator assigns learners.', // TODO review
  'home.card.unusual_signins.one': 'Unusual sign-ins on 1 account', // TODO review
  'home.card.unusual_signins.other': 'Unusual sign-ins on {count} accounts', // TODO review
  'home.card.unusual_signins.why': '5 or more failed sign-ins within 15 minutes, in the last 24 hours.', // TODO review
  'home.card.unusual_signins.action': 'See the audit log', // TODO review
  'home.attempts.one': '1 failed sign-in', // TODO review
  'home.attempts.other': '{count} failed sign-ins', // TODO review
  'home.systemOk': 'System is working', // TODO review
  'home.systemProblem': 'Reading reports is not working', // TODO review
  'home.card.teachers_unassigned.one': '1 teacher not assigned', // TODO review
  'home.card.teachers_unassigned.other': '{count} teachers not assigned', // TODO review
  'home.card.teachers_unassigned.action': 'See teachers', // TODO review
  'home.card.failed_signins.one': '1 failed sign-in in the last 24 hours', // TODO translate
  'home.card.failed_signins.other': '{count} failed sign-ins in the last 24 hours', // TODO translate
  'home.card.failed_signins.action': 'Review sign-ins', // TODO translate
  'home.card.system_health.one': 'System health', // TODO translate
  'health.database': 'Database', // TODO translate
  'health.reading': 'Reading reports', // TODO translate
  'health.storage': 'File storage', // TODO translate
  'health.ok': 'OK', // TODO translate
  'health.missing': 'Not installed', // TODO translate

  'reports.add': 'Add a report', // TODO review
  'reports.reading': 'Report uploaded. GABAY is reading it; you can leave this page.', // TODO translate
  'addReport.title': 'Add a report for {name}', // TODO review
  'addReport.intro': 'Fill in the details and add the pages. GABAY reads the report for you.', // TODO review
  'addReport.type': 'What kind of report is it?', // TODO review
  'addReport.informal': 'Informal', // TODO review
  'addReport.informalHelp': 'From the section adviser: checklists, observations, work samples', // TODO review
  'addReport.formal': 'Formal', // TODO review
  'addReport.formalHelp': 'A psychologist\'s or specialist\'s report', // TODO review
  'addReport.date': 'Date of the report', // TODO review
  'addReport.assessor': 'Assessed by', // TODO review
  'addReport.assessorExample': 'Name of the adviser or psychologist', // TODO review
  'addReport.notes': 'Notes (optional)', // TODO review
  'addReport.notesExample': 'Anything the person checking it should know', // TODO review
  'addReport.needType': 'Choose the kind of report.', // TODO review
  'addReport.needDate': 'Enter the date of the report.', // TODO review
  'addReport.needAssessor': 'Enter who did the assessment.', // TODO review
  'addReport.needPages': 'Add at least one page.', // TODO review
  'addReport.save': 'Save and start reading', // TODO review
  'addReport.retry': 'Upload the pages again', // TODO review
  'addReport.pagesFailed': 'The details are saved, but the pages were not uploaded. {reason}', // TODO review
  'addReport.next.title': 'What happens next', // TODO review
  'addReport.next.read': 'GABAY reads the pages.', // TODO review
  'addReport.next.readHelp': 'You can leave this page.', // TODO review
  'addReport.next.check': 'You check the findings.', // TODO review
  'addReport.next.checkHelp': 'They show up on your Home page when ready.', // TODO review
  'addReport.next.goals': 'GABAY suggests goals.', // TODO review
  'addReport.next.goalsHelp': 'Only from findings you approved.', // TODO review
  'addReport.private': 'Files are stored privately. Only the Coordinator, the School Head and the learner\'s own teachers can open them.', // TODO review
  'pages.title': 'Pages', // TODO review
  'pages.drop': 'Drag files here', // TODO review
  'pages.hint': 'PDF, JPG or PNG, up to {max} MB each. Photos are joined into one document.', // TODO review
  'pages.choose': 'Choose files', // TODO review
  'pages.camera': 'Take photos', // TODO review
  'pages.page': 'Page {number}', // TODO review
  'pages.pdf': 'PDF document', // TODO review
  'pages.up': 'Move page {number} up', // TODO review
  'pages.down': 'Move page {number} down', // TODO review
  'pages.remove': 'Remove page {number}', // TODO review
  'pages.moved': 'Page {from} is now page {to}.', // TODO review
  'pages.order': 'Drag the pages, or use the arrows, to put them in the right order.', // TODO review
  'pages.progress': 'Upload of page {number}', // TODO review
  'pages.sent': 'Uploaded', // TODO review
  'pages.saving': 'Checking and saving the pages…', // TODO review
  'pages.upload': 'Upload and start reading', // TODO review
  'pages.uploading': 'Uploading…', // TODO review
  'pages.error.type': '{name} can\'t be used. Choose PDF, JPG or PNG files.', // TODO review
  'pages.error.empty': '{name} is empty.', // TODO review
  'pages.error.size': '{name} is larger than the {max} MB limit.', // TODO review
  'pages.error.pdfAlone': 'Add one PDF, or photos. They can\'t be mixed.', // TODO review
  'pages.error.tooMany': 'A report can have up to {max} photos.', // TODO review
  'reports.ready': 'A report is ready to check.', // TODO translate
  'reports.tryAgain': 'Try reading again', // TODO translate
  'reports.readAgain': 'Read again', // TODO translate
  'reports.checkFindings': 'Check what GABAY found', // TODO translate
  'reports.checkText': 'Check the text', // TODO translate

  'term.open': 'What is "{term}"?', // TODO translate
  'term.iep': 'IEP', // TODO translate
  'term.iep.def': 'Individualized Education Program: the learner\'s plan for the school year.', // TODO translate
  'term.ilaw': 'ILAW', // TODO translate
  'term.ilaw.def': 'The log of learning activities done with the learner.', // TODO translate
  'term.baseline': 'Baseline', // TODO translate
  'term.baseline.def': 'What the learner can do now, before the goal starts.', // TODO translate
  'term.target': 'Target', // TODO translate
  'term.target.def': 'What the learner should be able to do by the end date.', // TODO translate
  'term.aimLine': 'Aim line', // TODO translate
  'term.aimLine.def': 'The straight path from the baseline to the target. Points below it mean the goal is falling behind.', // TODO translate
  'term.presentLevel': 'Present level', // TODO translate
  'term.presentLevel.def': 'How the learner is doing now in one area, such as reading or math.', // TODO translate
  'help.title': 'Help', // TODO review
  'help.open': 'Help', // TODO review
  'help.close': 'Close help', // TODO review
  'help.all': 'All help topics', // TODO review
  'help.pageIntro': 'Every help topic for your role. Press Help on any page for the part about that page.', // TODO review
  'help.contents': 'Help topics', // TODO review
  'help.statuses': 'What the statuses mean', // TODO review
  'help.status.check': 'You need to look at it and decide.', // TODO review
  'help.status.reading': 'GABAY is reading the report. It takes a minute or two.', // TODO review
  'help.status.not_started': 'Nothing has been done on this step yet.', // TODO review
  'help.status.done': 'This step is finished.', // TODO review
  'help.status.waitCoordinator': 'The SNED Coordinator does the next step.', // TODO review
  'help.status.waitTeacher': 'The teacher does the next step: logging the week.', // TODO review
  'help.status.upToDate': 'Every step is done for now.', // TODO review
  'help.words': 'Words used in GABAY', // TODO review
  'help.ask': 'Who to ask', // TODO review
  'help.ask.accounts': 'Accounts and passwords: the System Administrator.', // TODO review
  'help.ask.learners': 'Learners, reports, goals and IEPs: the SNED Coordinator.', // TODO review
  'help.topic.general.title': 'About GABAY', // TODO review
  'help.topic.general.purpose': 'GABAY helps the school plan and follow the IEPs of learners with special needs.', // TODO review
  'help.topic.general.step.1': 'The SNED Coordinator adds learners and their reports, checks what GABAY found and makes the IEP.', // TODO review
  'help.topic.general.step.2': 'Teachers log each week what they did and how each goal went.', // TODO review
  'help.topic.general.step.3': 'GABAY only suggests. People check, choose and approve everything.', // TODO review
  'help.topic.home.title': 'Home', // TODO review
  'help.topic.home.purpose': 'Your to-do list. The most urgent things come first, each with one button.', // TODO review
  'help.topic.home.step.1': 'Start with the first card and press its button.', // TODO review
  'help.topic.home.step.2': 'A card goes away when its work is done.', // TODO review
  'help.topic.home.step.3': 'The bell shows what changed while you were away.', // TODO review
  'help.topic.learners.title': 'Learners', // TODO review
  'help.topic.learners.purpose': 'Every learner you may see, the step each one is on and what to do next.', // TODO review
  'help.topic.learners.step.1': 'Search by name or learner code, or filter by grade, adviser or step.', // TODO review
  'help.topic.learners.step.2': 'Press the button under "Next step" to do that step.', // TODO review
  'help.topic.learners.step.3': 'Open a learner to see their reports, IEP, activities and progress.', // TODO review
  'help.topic.newLearner.title': 'Add a learner', // TODO review
  'help.topic.newLearner.purpose': 'Make the record of a new learner.', // TODO review
  'help.topic.newLearner.step.1': 'Fill in the name, learner code, birth date, grade and school year.', // TODO review
  'help.topic.newLearner.step.2': 'Press Save learner. If the code is taken, GABAY shows who has it.', // TODO review
  'help.topic.learner.title': 'Learner page', // TODO review
  'help.topic.learner.purpose': 'Everything about one learner, in tabs.', // TODO review
  'help.topic.learner.step.1': 'The tracker at the top shows the 5 steps: Report, Findings, Goals, IEP and Tracking.', // TODO review
  'help.topic.learner.step.2': 'The button under the tracker is the next thing to do.', // TODO review
  'help.topic.learner.step.3': 'Open a tab for reports, the IEP, activities (ILAW), progress or history.', // TODO review
  'help.topic.addReport.title': 'Add a report', // TODO review
  'help.topic.addReport.purpose': 'Upload a report about the learner so GABAY can read it.', // TODO review
  'help.topic.addReport.step.1': 'Choose the kind of report, its date and who wrote it.', // TODO review
  'help.topic.addReport.step.2': 'Add one PDF, or photos of the pages in their order.', // TODO review
  'help.topic.addReport.step.3': 'Press Save and start reading. The bell tells you when it is ready to check.', // TODO review
  'help.topic.check.title': 'Check what GABAY found', // TODO review
  'help.topic.check.purpose': 'The report is on the left and what GABAY found is on the right. You decide what is right.', // TODO review
  'help.topic.check.step.1': 'Read each finding. A "!" says why GABAY is not sure; "See page N" shows that page.', // TODO review
  'help.topic.check.step.2': 'If a page was read wrongly, fix its text, then press Update the findings.', // TODO review
  'help.topic.check.step.3': 'Change, remove or add findings.', // TODO review
  'help.topic.check.step.4': 'Press Looks right, approve. Only a person approves; GABAY only suggests.', // TODO review
  'help.topic.chooseGoals.title': 'Choose goals', // TODO review
  'help.topic.chooseGoals.purpose': 'GABAY suggests goals from the goal bank for each approved finding.', // TODO review
  'help.topic.chooseGoals.step.1': '"Strong match" and "Possible match" say how close a goal is, and "Why" says why.', // TODO review
  'help.topic.chooseGoals.step.2': 'Accept a goal, change its wording, or choose Not this one.', // TODO review
  'help.topic.chooseGoals.step.3': 'The chosen goals go into the IEP when it is created.', // TODO review
  'help.topic.iep.title': 'IEP', // TODO review
  'help.topic.iep.purpose': 'The learner\'s plan for the school year.', // TODO review
  'help.topic.iep.step.1': 'Fill in the plan details and the team. Your changes are saved as you type.', // TODO review
  'help.topic.iep.step.2': 'Open each goal with Edit and fill in the baseline.', // TODO review
  'help.topic.iep.step.3': 'When the checklist is empty, press Finalize. A finalized IEP is not changed; make an amendment instead.', // TODO review
  'help.topic.iep.step.4': 'Download DOCX gives a Word copy to print or sign.', // TODO review
  'help.topic.logWeek.title': 'Log the week', // TODO review
  'help.topic.logWeek.purpose': 'Write down what you did with the learner this week and how each goal went.', // TODO review
  'help.topic.logWeek.step.1': 'Pick an activity, or press Same as last week.', // TODO review
  'help.topic.logWeek.step.2': 'Tick the goals it worked on and enter how each one went.', // TODO review
  'help.topic.logWeek.step.3': 'Press Save log. Without internet it stays on this device until you save again.', // TODO review
  'help.topic.logWeek.step.4': 'An activity you do often: Save as a template, then next time press Use a template. Only you see your templates.', // TODO review
  'help.topic.evaluation.title': 'Year-end evaluation', // TODO review
  'help.topic.evaluation.purpose': 'A summary of the learner\'s year, built from the records.', // TODO review
  'help.topic.evaluation.step.1': 'Read the draft. Each sentence points to the records it comes from.', // TODO review
  'help.topic.evaluation.step.2': 'Change what is not right, then press Finalize.', // TODO review
  'help.topic.evaluation.step.3': 'Once finalized, the School Head and the learner\'s teachers can read it.', // TODO review
  'help.topic.evaluation.step.4': 'A finalized evaluation has Download DOCX for a Word copy to print and sign. Each download is logged.', // TODO review
  'help.topic.goalBank.title': 'Goal bank', // TODO review
  'help.topic.goalBank.purpose': 'All the goals GABAY can suggest.', // TODO review
  'help.topic.goalBank.step.1': 'Search, or filter by area and status.', // TODO review
  'help.topic.goalBank.step.2': 'Write a goal in its four parts and send it for review.', // TODO review
  'help.topic.goalBank.step.3': 'A new goal is suggested only after it is activated.', // TODO review
  'help.topic.goalImport.title': 'Import goals from a spreadsheet', // TODO review
  'help.topic.goalImport.purpose': 'Add many goals at once from a CSV file.', // TODO review
  'help.topic.goalImport.step.1': 'Download the template and write one goal per row, in its four parts.', // TODO review
  'help.topic.goalImport.step.2': 'Save it as CSV and choose the file. GABAY checks every row and says what to fix.', // TODO review
  'help.topic.goalImport.step.3': 'Import adds only the good rows. They wait for review until a Coordinator activates them.', // TODO review
  'help.topic.alerts.title': 'Progress alerts', // TODO review
  'help.topic.alerts.purpose': 'Goals that are falling behind, or that have no recent data.', // TODO review
  'help.topic.alerts.step.1': 'Start with the first row: it is the furthest behind.', // TODO review
  'help.topic.alerts.step.2': 'Open the learner to see the chart and add data.', // TODO review
  'help.topic.analytics.title': 'Analytics', // TODO review
  'help.topic.analytics.purpose': 'Numbers for the whole school, a grade or an adviser.', // TODO review
  'help.topic.analytics.step.1': 'Choose the school year, grade or adviser.', // TODO review
  'help.topic.analytics.step.2': 'Press a number to see the learners behind it.', // TODO review
  'help.topic.users.title': 'Users', // TODO review
  'help.topic.users.purpose': 'The accounts of everyone who uses GABAY.', // TODO review
  'help.topic.users.step.1': 'Add a user and choose their role.', // TODO review
  'help.topic.users.step.2': 'Give them their password in person or by phone.', // TODO review
  'help.topic.users.step.3': 'Reset a password or make an account inactive here. Accounts are never deleted.', // TODO review
  'help.topic.audit.title': 'Audit log', // TODO review
  'help.topic.audit.purpose': 'Who did what, and when. Nobody can change it.', // TODO review
  'help.topic.audit.step.1': 'Choose what, who and the dates, then press Show results.', // TODO review
  'help.topic.audit.step.2': 'Open Details on a row to see more.', // TODO review
  'help.topic.audit.step.3': 'Download CSV saves the list; the download is logged too.', // TODO review
  'help.topic.schoolYear.title': 'School year', // TODO review
  'help.topic.schoolYear.purpose': 'Set up the school years and choose the current one.', // TODO review
  'help.topic.schoolYear.step.1': 'Add the next school year; its dates are filled in for you.', // TODO review
  'help.topic.schoolYear.step.2': 'Make it current when it starts.', // TODO review
  'help.topic.schoolYear.step.3': 'Start the new school year moves the learners to their next grade.', // TODO review
  'help.topic.schoolYear.step.4': 'Checking new goals: the Administrator can let a school with one Coordinator activate its own goals.', // TODO review
  'help.topic.health.title': 'System health', // TODO review
  'help.topic.health.purpose': 'Whether the database, the reading of reports and the file storage work.', // TODO review
  'help.topic.health.step.1': 'Each line says OK, or what is missing.', // TODO review
  'help.topic.health.step.2': 'Tell the person who installed GABAY when something is missing.', // TODO review
  'help.topic.password.title': 'Change password', // TODO review
  'help.topic.password.purpose': 'Choose a new password for your account.', // TODO review
  'help.topic.password.step.1': 'Type your current password, then the new one twice.', // TODO review
  'help.topic.password.step.2': 'The checklist shows what the new password still needs.', // TODO review

  // --- Stage 16 Phase 2 ---
  'common.save': 'Save', // TODO translate
  'common.saving': 'Saving…', // TODO translate
  'common.cancel': 'Cancel', // TODO translate
  'common.edit': 'Edit', // TODO translate
  'common.remove': 'Remove', // TODO translate
  'common.delete': 'Delete', // TODO review
  'common.add': 'Add', // TODO translate
  'common.undo': 'Undo', // TODO translate
  'common.close': 'Close', // TODO translate
  'common.loading': 'Loading…', // TODO translate
  'autosave.saving': 'Saving…', // TODO translate
  'autosave.saved': 'Saved {time}', // TODO translate
  'autosave.pending': 'Changes not saved yet…', // TODO translate
  'autosave.failed': 'Not saved.', // TODO translate
  'autosave.retry': 'Retry', // TODO translate

  'review.title': 'Check what GABAY found', // TODO translate
  'review.back': 'Back to the learner', // TODO translate
  'review.report': 'The report', // TODO translate
  'review.pages': 'Pages of the report', // TODO translate
  'review.pageN': 'Page {page}', // TODO translate
  'review.pageHard': 'Page {page}, hard to read', // TODO translate
  'review.loadingReport': 'Opening the report…', // TODO translate
  'review.hardPageHelp': 'This page was hard to read. Compare the text with the report and fix it if needed.', // TODO translate
  'review.fixText': 'Fix the text of this page', // TODO translate
  'review.pageText': 'Text GABAY read on page {page}', // TODO translate
  'review.savePage': 'Save the text', // TODO translate
  'review.undoFix': 'Use the text GABAY read', // TODO translate
  'review.pageUnreadable': 'GABAY could not read this page. Add what it says by hand on the right.', // TODO translate
  'review.found': 'What GABAY found', // TODO translate
  'review.toCheck.one': '1 item to check', // TODO translate
  'review.toCheck.other': '{count} items to check', // TODO translate
  'review.reason.lowPage': 'From a page that was hard to read.', // TODO translate
  'review.reason.both': 'Found as both a strength and a need. Keep the right one.', // TODO translate
  'review.finding': 'GABAY is still finding the findings in this report…', // TODO translate
  'review.findNow': 'Find the findings now', // TODO translate
  'review.stale': 'The text changed after these findings were found.', // TODO translate
  'review.refresh': 'Update the findings', // TODO translate
  'review.refreshConfirm': 'Changes made in this list will be replaced by what GABAY finds in the corrected text.', // TODO review
  'review.refreshTitle': 'Find the findings again?', // TODO review
  'review.refreshOk': 'Find again', // TODO review
  'review.alreadyApproved': 'These findings are approved and used for choosing goals.', // TODO translate
  'review.approve': 'Looks right, approve', // TODO translate
  'review.approveConfirm': 'The report is marked as done, and the findings are used to suggest goals.', // TODO review
  'review.approveTitle': 'Approve these findings?', // TODO review
  'review.approveOk': 'Approve findings', // TODO review
  'review.approved': 'Findings approved. Next: choose the goals.', // TODO translate
  'review.needsCoordinator': 'The SNED Coordinator approves these findings.', // TODO translate
  'review.changeApproved': 'Change the findings', // TODO translate
  'review.nextGoals': 'Next: choose goals', // TODO translate
  'review.removed': 'Finding removed.', // TODO translate
  'review.findingText': 'Finding', // TODO translate
  'review.category': 'Kind', // TODO translate
  'review.area': 'Area', // TODO translate
  'review.addedByHand': 'Added by hand', // TODO translate
  'review.seePage': 'See page {page}', // TODO translate
  'review.addMissing': 'Add something GABAY missed', // TODO translate
  'review.history': 'Report history', // TODO translate

  'match.title': 'Choose goals', // TODO translate
  'match.intro.one': 'Goals from the goal bank for this learner\'s approved need. A person always decides.', // TODO translate
  'match.intro.other': 'Goals from the goal bank for this learner\'s {count} approved needs. A person always decides.', // TODO translate
  'match.strong': 'Strong match', // TODO translate
  'match.possible': 'Possible match', // TODO translate
  'match.why': 'Why:', // TODO translate
  'match.reasonNeed': 'matches the need "{need}"', // TODO translate
  'match.reasonArea': 'same area ({area})', // TODO translate
  'match.accept': 'Accept', // TODO translate
  'match.change': 'Change wording', // TODO translate
  'match.notThis': 'Not this one', // TODO translate
  'match.find': 'Find goals', // TODO translate
  'match.findAgain': 'Find goals again', // TODO translate
  'match.finding': 'Finding goals…', // TODO translate
  'match.found': 'Goals found. Check the suggestions for each need.', // TODO translate
  'match.moreOptions': 'More options', // TODO translate
  'match.addOwn': 'Add a goal myself', // TODO translate
  'match.noNeeds': 'There are no approved findings yet. Check and approve the report first.', // TODO translate
  'match.lastFound': 'Found {date} by {name}', // TODO translate
  'match.strongCount.one': '1 strong match', // TODO translate
  'match.strongCount.other': '{count} strong matches', // TODO translate
  'match.acceptAll': 'Accept all strong matches', // TODO translate
  'match.acceptAllConfirm': 'You can undo it.', // TODO review
  'match.acceptAllTitle.one': 'Accept the strong match?', // TODO review
  'match.acceptAllTitle.other': 'Accept all {count} strong matches?', // TODO review
  'match.acceptAllOk': 'Accept', // TODO review
  'match.acceptedAll.one': '1 goal accepted.', // TODO translate
  'match.acceptedAll.other': '{count} goals accepted.', // TODO translate
  'match.notYet': 'Goals have not been found for this learner yet.', // TODO translate
  'match.need': 'Need:', // TODO translate
  'match.seeReport': 'See the report', // TODO translate
  'match.noneForNeed': 'No close goal in the goal bank. Add one yourself.', // TODO translate
  'match.addedByHand': 'added by hand', // TODO translate
  'match.selected': 'Chosen goals ({count})', // TODO translate
  'match.selectedEmpty': 'Accepted goals appear here and go into the IEP.', // TODO translate
  'match.nextIep': 'Next: finish the IEP', // TODO translate

  'iep.removedFinding': 'Item removed from the IEP.', // TODO translate
  'iep.removedGoal': 'Goal removed from the IEP.', // TODO translate

  'quicklog.title': 'Log the week', // TODO translate
  'quicklog.date': 'Date', // TODO translate
  'quicklog.what': 'What did you do?', // TODO translate
  'quicklog.recent': 'Recent activities', // TODO translate
  'quicklog.describe': 'Short description', // TODO translate
  'quicklog.response': 'How did the learner respond? (optional)', // TODO translate
  'quicklog.howItWent': 'How did it go?', // TODO translate
  'quicklog.correct': 'Correct', // TODO translate
  'quicklog.note': 'Note (optional)', // TODO translate
  'quicklog.save': 'Save log', // TODO translate
  'quicklog.saved': 'Saved: activity and progress for {goal}.', // TODO review
  'quicklog.another': 'Log another', // TODO translate
  'quicklog.notSaved': 'Not saved yet. Try again.', // TODO review
  'quicklog.noIep': 'This learner needs a finalized IEP before you can log the week.', // TODO translate
  'quicklog.open': 'Log the week', // TODO translate
  'quicklog.goals': 'Which goals did this work on?', // TODO review
  'quicklog.goalsHint': 'GABAY suggests goals from what you wrote. Tick the ones that fit.', // TODO review
  'quicklog.goalN': 'Goal {number}', // TODO review
  'quicklog.goalSaved': 'Saved', // TODO review
  'quicklog.ofTotal': 'of {total}', // TODO review
  'quicklog.outOf': 'Out of', // TODO review
  'quicklog.more': 'One more', // TODO review
  'quicklog.less': 'One less', // TODO review
  'quicklog.byCount': 'Count correct', // TODO review
  'quicklog.byPercent': 'Enter a percent', // TODO review
  'quicklog.value': 'Result', // TODO review
  'quicklog.rating': 'Rating from 1 to 4', // TODO review
  'quicklog.notYet': 'Not yet', // TODO review
  'quicklog.alone': 'Did it alone', // TODO review
  'quicklog.sameAsLast': 'Same as last week', // TODO review
  'quicklog.tpl.use': 'Use a template', // TODO review
  'quicklog.tpl.title': 'Your activity templates', // TODO review
  'quicklog.tpl.intro': 'Choose one to fill in what you did and tick this learner\'s goals with the same skills. Only you see your templates.', // TODO review
  'quicklog.tpl.none': 'No templates yet. Write what you did, tick the goals, then press “Save as a template”.', // TODO review
  'quicklog.tpl.count': '{count} of {limit} templates', // TODO review
  'quicklog.tpl.rename': 'Rename', // TODO review
  'quicklog.tpl.renameOf': 'Rename {title}', // TODO review
  'quicklog.tpl.newName': 'New name for “{title}”', // TODO review
  'quicklog.tpl.delete': 'Delete', // TODO review
  'quicklog.tpl.deleteOf': 'Delete {title}', // TODO review
  'quicklog.tpl.deleteTitle': 'Delete “{title}”?', // TODO review
  'quicklog.tpl.deleteText': 'Logs already saved with it stay as they are.', // TODO review
  'quicklog.tpl.used': 'Filled in from “{title}”.', // TODO review
  'quicklog.tpl.skipped.one': '1 skill is not in this learner\'s IEP and was skipped.', // TODO review
  'quicklog.tpl.skipped.other': '{count} skills are not in this learner\'s IEP and were skipped.', // TODO review
  'quicklog.tpl.keep': 'Save as a template', // TODO review
  'quicklog.tpl.keepHint': 'Keeps the activity and the skills of the ticked goals, to use again with any learner.', // TODO review
  'quicklog.tpl.saved': 'Saved as a template: “{title}”.', // TODO review
  'quicklog.copied': 'Copied from “{title}”.', // TODO review
  'quicklog.today': 'today', // TODO review
  'quicklog.change': 'Change', // TODO review
  'quicklog.changeLearner': 'Choose another learner', // TODO review
  'quicklog.draftKept': 'Draft kept', // TODO review
  'quicklog.offline': 'No signal? What you typed stays on this device until it is saved.', // TODO review
  'quicklog.restored': 'We kept what you typed last time.', // TODO review
  'quicklog.restoredPart': 'Part of this log is already saved. Press “Save log” to finish it.', // TODO review
  'quicklog.startOver': 'Start over', // TODO review
  'quicklog.partSaved': 'Already saved: {goals}.', // TODO review
  'quicklog.err.title': 'Write what you did.', // TODO review
  'quicklog.err.goals': 'Tick at least one goal.', // TODO review
  'quicklog.err.empty': 'Enter the result for this goal.', // TODO review
  'quicklog.err.total': 'Enter a total from 1 to {max}.', // TODO review
  'quicklog.err.over': 'This cannot be more than {total}.', // TODO review
  'quicklog.err.range': 'Enter a number from {min} to {max}.', // TODO review
  'quicklog.err.rangeAbove': 'Enter a number above {min}, up to {max}.', // TODO review
  'quicklog.err.whole': 'Enter a whole number.', // TODO review
  'progress.started': 'Started at', // TODO review
  'progress.now': 'Now', // TODO review
  'progress.target': 'Target', // TODO review
  'progress.recent': 'Recent records', // TODO review
  'progress.noRecords': 'Nothing logged for this goal yet.', // TODO review
  'progress.today': 'Today', // TODO review
  'progress.of': '{value} of {total}', // TODO review
  'progress.logGoal': 'Log progress for this goal', // TODO review
  'progress.intro': 'Goals of the active IEP (v{version}). The dotted aim line runs from the baseline to the target. A goal is falling behind when the middle of its last 3 results is below that line.', // TODO review

  'nav.schoolYear': 'School year', // TODO translate
  'nav.health': 'System health', // TODO translate
  'home.card.system_health.action': 'Open system health', // TODO translate
  'home.card.school_year_setup.one': 'Set up the school year', // TODO translate
  'home.card.school_year_setup.action': 'Set up school year', // TODO translate
  'home.card.school_year_next.one': 'The school year ends soon. Add the next one.', // TODO translate
  'home.card.school_year_next.action': 'Add next school year', // TODO translate
  'home.card.learners_not_moved.one': '1 learner is still in last school year', // TODO translate
  'home.card.learners_not_moved.other': '{count} learners are still in last school year', // TODO translate
  'home.card.learners_not_moved.action': 'Start the new school year', // TODO translate

  'sy.title': 'School year', // TODO translate
  'sy.intro': 'The current school year is used for new learners, teacher assignments and reports.', // TODO translate
  'sy.notSetUp': 'No school year is set up yet. GABAY is guessing {year} from today\'s date.', // TODO translate
  'sy.year': 'School year', // TODO translate
  'sy.dates': 'Dates', // TODO translate
  'sy.status': 'Status', // TODO translate
  'sy.start': 'First day', // TODO translate
  'sy.end': 'Last day', // TODO translate
  'sy.none': 'No school years yet.', // TODO translate
  'sy.current': 'Current', // TODO translate
  'sy.changeDates': 'Change dates', // TODO translate
  'sy.makeCurrent': 'Make current', // TODO translate
  'sy.makeCurrentConfirm': 'Learners are not moved; use "Start the new school year" for that.', // TODO review
  'sy.makeCurrentTitle': 'Make {year} the current school year?', // TODO review
  'sy.madeCurrent': '{year} is now the current school year.', // TODO translate
  'sy.saved': 'Dates saved.', // TODO translate
  'sy.add': 'Add a school year', // TODO translate
  'sy.created': '{year} added.', // TODO translate
  'sy.rolloverTitle': 'Start the new school year', // TODO translate
  'settings.goalReview.title': 'Checking new goals', // TODO review
  'settings.goalReview.label': 'A second Coordinator activates new goals', // TODO review
  'settings.goalReview.hint': 'The person who wrote a goal can\'t activate it. Turn this off only when the school has one Coordinator.', // TODO review
  'settings.goalReview.isOn': 'A second Coordinator activates new goals: the person who wrote a goal can\'t activate it. The Administrator can change this.', // TODO review
  'settings.goalReview.isOff': 'Goals are activated without a second check: the person who wrote a goal can activate it. The Administrator can change this.', // TODO review
  'settings.goalReview.offTitle': 'Turn off the second check?', // TODO review
  'settings.goalReview.offText': 'Coordinators will be able to activate the goals they wrote themselves. Do this only when the school has one Coordinator. The change is written to the audit log.', // TODO review
  'settings.goalReview.offConfirm': 'Turn it off', // TODO review
  'settings.goalReview.savedOn': 'Saved. A second Coordinator now activates new goals.', // TODO review
  'settings.goalReview.savedOff': 'Saved. Goals are now activated without a second check.', // TODO review
  'sy.rolloverIntro': 'Move learners to the next school year and grade, and keep their teachers. Last year\'s IEPs and records stay as they are.', // TODO translate
  'sy.startRollover': 'Start the new school year', // TODO translate
  'sy.addFirst': 'Add the next school year first (Administrator).', // TODO translate

  'roll.intro': 'Check each learner, change the grade if needed, then confirm. Nothing changes until you confirm.', // TODO translate
  'roll.to': 'Move learners to', // TODO translate
  'roll.from': 'From {from} to {to}: {count} active learners', // TODO translate
  'roll.include': 'Move', // TODO translate
  'roll.includeOne': 'Move {name}', // TODO translate
  'roll.learner': 'Learner', // TODO translate
  'roll.now': 'Now', // TODO translate
  'roll.next': 'In {year}', // TODO translate
  'roll.nextFor': 'Grade in the new school year for {name}', // TODO translate
  'roll.teachers': 'Teachers', // TODO translate
  'roll.graduates': 'Graduates', // TODO translate
  'roll.empty': 'No active learners to move.', // TODO translate
  'roll.copyTeachers': 'Keep the same teachers for the new school year', // TODO translate
  'roll.summary': '{move} move up · {graduate} graduate · {skip} stay', // TODO translate
  'roll.start': 'Start {year}', // TODO translate
  'roll.confirm': '{move} learners move to {to} and {graduate} are marked as graduated. {to} becomes the current school year.', // TODO review
  'roll.confirmTitle': 'Start {to}?', // TODO review
  'roll.doneTitle': '{year} has started', // TODO translate
  'roll.done': '{moved} moved up, {graduated} graduated, {skipped} stayed. {copied} teacher assignments kept.', // TODO translate
  'roll.nextSteps': 'Next: each learner needs a new IEP for this school year. Progress logging uses the new IEP once it is finalized.', // TODO translate

  'health.title': 'System health', // TODO translate
  'health.checkedAt': 'Checked {time}', // TODO translate
  'health.refresh': 'Check again', // TODO translate
  'health.fix': 'Fix this', // TODO translate
  'health.overall.ok': 'Everything is working.', // TODO translate
  'health.overall.warn': 'Working, but something needs attention.', // TODO translate
  'health.overall.error': 'Something is not working.', // TODO translate
  'health.status.ok': 'working', // TODO translate
  'health.status.warn': 'needs attention', // TODO translate
  'health.status.error': 'not working', // TODO translate
  'health.check.database': 'Database', // TODO translate
  'health.check.reading': 'Reading reports', // TODO translate
  'health.check.storage': 'File storage', // TODO translate
  'health.check.worker': 'Background reading', // TODO translate
  'health.check.goals': 'Goal bank', // TODO translate
  'health.check.ai': 'Writing help', // TODO translate
  'health.check.school_year': 'School year', // TODO translate
  'health.check.signins': 'Sign-ins', // TODO translate
  'health.detail.database.ok': 'Connected.', // TODO translate
  'health.detail.database.unreachable': 'GABAY cannot reach the database.', // TODO translate
  'health.detail.reading.ok': 'Ready to read scanned reports.', // TODO translate
  'health.detail.reading.missing': 'The reading program (Tesseract) is not installed, so uploaded scans cannot be read.', // TODO translate
  'health.detail.storage.local': 'Files are saved on this server.', // TODO translate
  'health.detail.storage.not_writable': 'GABAY cannot save files on this server.', // TODO translate
  'health.detail.storage.supabase': 'Files are saved in cloud storage.', // TODO translate
  'health.detail.storage.not_configured': 'Cloud storage is chosen but not set up.', // TODO translate
  'health.detail.worker.idle': 'Nothing waiting.', // TODO translate
  'health.detail.worker.busy': '{waiting} waiting, {reading_now} being read now.', // TODO translate
  'health.detail.worker.failures': '{failed_24h} reports could not be read in the last 24 hours.', // TODO translate
  'health.detail.worker.stalled': '{waiting} reports have waited {oldest_wait_minutes} minutes. The background reader is probably not running.', // TODO translate
  'health.detail.goals.ready': '{active} goals, all ready for matching.', // TODO translate
  'health.detail.goals.updating': '{ready} of {active} goals ready for matching.', // TODO translate
  'health.detail.goals.no_goals': 'The goal bank is empty. Load the starter goals (seed_goal_bank) or ask the SNED Coordinator to add goals.', // TODO translate
  'health.detail.goals.drafts_only': 'No active goals yet: {drafts} draft goals are waiting for the SNED Coordinator to review and activate them in the Goal bank. Goal suggestions start after that.', // TODO translate
  'health.detail.ai.off': 'Off. Evaluations use templates.', // TODO translate
  'health.detail.ai.on': 'On.', // TODO translate
  'health.detail.ai.missing_key': 'Turned on, but the key is missing. Evaluations use templates.', // TODO translate
  'health.detail.school_year.ok': '{current}, until {end_date}.', // TODO translate
  'health.detail.school_year.not_set': 'Not set up. GABAY is guessing {guessed}.', // TODO translate
  'health.detail.school_year.ended': '{current} has ended. Add and start the next school year.', // TODO translate
  'health.detail.school_year.learners_not_moved': '{learners_not_moved} active learners are not in {current} yet.', // TODO translate
  'health.detail.signins.ok': '{failed_24h} failed sign-ins in the last 24 hours.', // TODO translate
  'health.detail.signins.many_failures': '{failed_24h} failed sign-ins and {blocked_24h} blocked in the last 24 hours.', // TODO translate
  'health.counts': 'In use', // TODO translate
  'health.learners.one': '1 active learner', // TODO translate
  'health.learners.other': '{count} active learners', // TODO translate
  'health.backup': 'Backups are not checked here: follow docs/BACKUP_PROCEDURE.md.', // TODO translate

  'goals.new': 'Write a goal', // TODO review
  'goals.writtenBy': 'Written by {name}', // TODO review
  'goals.activatedBy': 'Activated by {name}', // TODO review
  'goals.otherActivates': 'Another Coordinator activates this goal.', // TODO review
  'goals.activate': 'Activate', // TODO review
  'goals.activateOf': 'Activate goal {code}', // TODO review
  'goals.activated': 'Goal {code} activated. GABAY can suggest it now.', // TODO review
  'goals.noSecondCheck': 'Goals are activated without a second check: the Administrator turned it off on the School year page.', // TODO review
  'goals.import.open': 'Import from a spreadsheet', // TODO review
  'goals.import.title': 'Import goals from a spreadsheet', // TODO review
  'goals.import.subtitle': 'Goal bank', // TODO review
  'goals.import.intro': 'Write one goal per row in Excel or Google Sheets, save it as CSV, then choose the file here. GABAY checks every row before anything is added.', // TODO review
  'goals.import.step1': '1. Start from the template', // TODO review
  'goals.import.templateText': 'The template has the column names and two example rows. Keep the column names and replace the examples with your goals.', // TODO review
  'goals.import.template': 'Download the template', // TODO review
  'goals.import.columns': 'What goes in each column', // TODO review
  'goals.import.col.area': 'An area of the goal bank, such as Mathematics.', // TODO review
  'goals.import.col.skill': 'A skill in that area, such as Addition and subtraction.', // TODO review
  'goals.import.col.condition': 'When or with what, such as “Given 10 subtraction facts and counters”.', // TODO review
  'goals.import.col.behavior': 'What the learner will do, such as “write the answers”.', // TODO review
  'goals.import.col.criterion': 'How well, such as “with 80% accuracy”.', // TODO review
  'goals.import.col.time_frame': 'By when, such as “by the end of the second quarter”.', // TODO review
  'goals.import.col.measured_by': 'Percent accuracy, Trials, Frequency, Duration, Rate, Rubric level or Checklist.', // TODO review
  'goals.import.col.target': 'The number to reach, such as 80.', // TODO review
  'goals.import.col.unit': '%, trials, times, minutes, words per minute or rubric level.', // TODO review
  'goals.import.col.grades': 'K-3, 4-6, 7-10, 11-12 or any. Empty means any.', // TODO review
  'goals.import.step2': '2. Choose the file', // TODO review
  'goals.import.file': 'CSV file', // TODO review
  'goals.import.fileHint': 'At most 500 goals in one file.', // TODO review
  'goals.import.checking': 'Checking the file…', // TODO review
  'goals.import.summary.one': '{name}: {count} goal is ready to import.', // TODO review
  'goals.import.summary.other': '{name}: {count} goals are ready to import.', // TODO review
  'goals.import.problems.one': '{count} row has a problem and will be left out.', // TODO review
  'goals.import.problems.other': '{count} rows have problems and will be left out.', // TODO review
  'goals.import.rows': 'Rows in the file', // TODO review
  'goals.import.onlyProblems': 'Show only rows with problems', // TODO review
  'goals.import.row': 'Row', // TODO review
  'goals.import.goal': 'Goal', // TODO review
  'goals.import.check': 'Check', // TODO review
  'goals.import.ready': 'Ready', // TODO review
  'goals.import.leftOut': 'Left out', // TODO review
  'goals.import.noSentence': 'No goal sentence yet: a part is missing.', // TODO review
  'goals.import.submit.one': 'Import {count} goal', // TODO review
  'goals.import.submit.other': 'Import {count} goals', // TODO review
  'goals.import.importing': 'Importing…', // TODO review
  'goals.import.confirmTitle.one': 'Import {count} goal?', // TODO review
  'goals.import.confirmTitle.other': 'Import {count} goals?', // TODO review
  'goals.import.confirmText': 'They will wait for review. Nobody can use them in an IEP until a Coordinator activates them. Rows with problems are left out.', // TODO review
  'goals.import.confirm': 'Import', // TODO review
  'goals.import.done.one': '{count} goal imported. It is waiting for review.', // TODO review
  'goals.import.done.other': '{count} goals imported. They are waiting for review.', // TODO review
  'goals.intro': 'Measurable goals GABAY can suggest. Only Active goals are ever suggested.', // TODO review
  'goals.areasAndSkills': 'Areas and skills', // TODO review
  'goals.back': 'Back to the goals', // TODO review
  'goals.status.active': 'Active', // TODO review
  'goals.status.draft': 'Waiting for review', // TODO review
  'goals.status.archived': 'Archived', // TODO review
  'goals.statusLabel': 'Goal status', // TODO review
  'goals.area': 'Area', // TODO review
  'goals.allAreas': 'All areas', // TODO review
  'goals.search': 'Search goals', // TODO review
  'goals.searchHint': 'Search goals or codes', // TODO review
  'goals.more': 'More filters', // TODO review
  'goals.skill': 'Skill', // TODO review
  'goals.allSkills': 'All skills', // TODO review
  'goals.pickArea': 'Choose an area first', // TODO review
  'goals.gradeBand': 'Grades', // TODO review
  'goals.allGrades': 'All grades', // TODO review
  'goals.measuredBy': 'Measured by', // TODO review
  'goals.allMethods': 'All ways of measuring', // TODO review
  'goals.measuredByLine': 'Measured by: {method}', // TODO review
  'goals.grades': 'Grades {band}', // TODO review
  'goals.anyGrade': 'Any grade', // TODO review
  'goals.used.one': 'used in 1 IEP', // TODO review
  'goals.used.other': 'used in {count} IEPs', // TODO review
  'goals.notUsed': 'not in an IEP yet', // TODO review
  'goals.edit': 'Edit', // TODO review
  'goals.editOf': 'Edit goal {code}', // TODO review
  'goals.details': 'Details', // TODO review
  'goals.detailsOf': 'Details of goal {code}', // TODO review
  'goals.loading': 'Loading goals…', // TODO review
  'goals.none': 'No goals match these filters.', // TODO review
  'goals.emptyBank': 'The goal bank is empty. Write the first goal, or ask whoever installed GABAY to load the starter goals.', // TODO review
  'goals.showing': 'Showing {shown} of {total}', // TODO review
  'goals.showMore': 'Show {count} more', // TODO review
  'goals.similarLabel': 'Find goals like this', // TODO review
  'goals.similarHint': 'Describe a need, e.g. “has difficulty with subtraction”', // TODO review
  'goals.findSimilar': 'Find similar goals', // TODO review
  'goals.searching': 'Searching…', // TODO review
  'goals.clear': 'Clear', // TODO review
  'goals.prepared.one': 'Done. 1 goal is ready for matching.', // TODO review
  'goals.prepared.other': 'Done. {count} goals are ready for matching.', // TODO review
  'goals.sent': 'Goal {code} is waiting for review. GABAY can suggest it once it is Active.', // TODO review
  'goals.writeIntro': 'Fill the four parts. GABAY joins them into one sentence.', // TODO review
  'goals.part.condition': '1 · When or with what? (condition)', // TODO review
  'goals.part.behavior': '2 · The learner will… (what they do)', // TODO review
  'goals.part.criterion': '3 · How well? (criterion)', // TODO review
  'goals.part.timeframe': '4 · For how long? (time frame)', // TODO review
  'goals.partHint.condition': 'e.g. Given 10 picture cards', // TODO review
  'goals.partHint.behavior': 'e.g. name the object in each card', // TODO review
  'goals.partHint.criterion': 'e.g. 8 of 10 correctly', // TODO review
  'goals.partHint.timeframe': 'e.g. in 3 sessions in a row', // TODO review
  'goals.gap.condition': 'condition', // TODO review
  'goals.gap.behavior': 'what they do', // TODO review
  'goals.gap.criterion': 'how well', // TODO review
  'goals.gap.timeframe': 'time frame', // TODO review
  'goals.partMissing': 'Fill in this part.', // TODO review
  'goals.preview': 'Preview', // TODO review
  'goals.chooseArea': 'Choose an area', // TODO review
  'goals.chooseSkill': 'Choose a skill', // TODO review
  'goals.target': 'Target number', // TODO review
  'goals.targetHint': 'The aim shown in progress charts.', // TODO review
  'goals.unit': 'Unit', // TODO review
  'goals.targetNote': 'Words after the target (optional)', // TODO review
  'goals.targetNoteHint': 'Shown after the target in the IEP, e.g. “across 3 sessions”.', // TODO review
  'goals.send': 'Send for review', // TODO review
  'goals.sendNote': 'A second person checks new goals before GABAY can suggest them.', // TODO review
  'goals.saving': 'Saving…', // TODO review
  'goals.saveChanges': 'Save changes', // TODO review
  'goals.cancel': 'Cancel', // TODO review
  'goals.ready.one': '{ready} of 1 active goal is ready for matching', // TODO translate
  'goals.ready.other': '{ready} of {count} active goals are ready for matching', // TODO translate
  'goals.notReady.one': '1 is being prepared', // TODO translate
  'goals.notReady.other': '{count} are being prepared', // TODO translate
  'goals.prepare': 'Prepare goals for matching', // TODO translate
  'goals.preparing': 'Preparing… (the first time can take a few minutes)', // TODO translate
  'goals.readyOne': 'Ready for matching', // TODO translate
  'goals.notReadyOne': 'Not ready for matching yet', // TODO translate
  'goals.similarTitle': 'Goals that look alike', // TODO translate
  'goals.similarNone': 'No goals are ready for matching yet.', // TODO translate
  'goals.verySimilar': 'Very similar', // TODO translate
  'tab.assessments': 'Assessments', // TODO translate
  'tab.iep': 'IEP', // TODO translate
  'tab.ilaw': 'ILAW', // TODO translate
  'tab.progress': 'Progress', // TODO translate
  'tab.evaluations': 'Evaluations', // TODO translate
  'tab.history': 'History', // TODO translate
  'learner.notFound': 'Learner not found', // TODO translate
  'learners.introRead': 'Learners you have access to.', // TODO translate
  'learners.add': 'Add a learner', // TODO review
  'learners.new': 'Add a learner', // TODO review
  'learnerForm.intro': 'Everything is needed except the middle name. You can change it later.', // TODO review
  'learnerForm.about': 'About the learner', // TODO review
  'learnerForm.school': 'School details', // TODO review
  'learnerForm.teachers': 'Teachers who will log this learner\'s week', // TODO review
  'learnerForm.addTeacher': 'Add', // TODO review
  'learnerForm.chooseTeacher': 'Choose a teacher', // TODO review
  'learnerForm.noMoreTeachers': 'No more active teachers', // TODO review
  'learnerForm.removeTeacher': 'Remove {name}', // TODO review
  'learnerForm.codeTaken': 'Code {code} already belongs to {name}.', // TODO review
  'learnerForm.openProfile': 'Open their profile', // TODO review
  'learnerForm.toFix.one': '1 thing to fix before saving', // TODO review
  'learnerForm.toFix.other': '{count} things to fix before saving', // TODO review
  'learnerForm.save': 'Save learner', // TODO review
  'learnerForm.saved': 'Added {name}.', // TODO review
  'learnerForm.teachersFailed': 'We couldn\'t add {names}. Add them again below.', // TODO review
  'learnerForm.after.title': 'After you save', // TODO review
  'learnerForm.after.report': 'The learner\'s page opens at step 1, so you can add the report.', // TODO review
  'learnerForm.after.teachers': 'The teachers you added can see the learner right away.', // TODO review
  'learnerForm.after.never': 'Learner records are never deleted. If a learner leaves, change their status to Transferred or Graduated.', // TODO review
  'learners.countActive.one': '1 active learner', // TODO review
  'learners.countActive.other': '{count} active learners', // TODO review
  'learners.count.one': '1 learner', // TODO review
  'learners.count.other': '{count} learners', // TODO review
  'learners.needYou.one': '1 needs something from you', // TODO review
  'learners.needYou.other': '{count} need something from you', // TODO review
  'learners.code': 'Code {code}', // TODO review
  'learners.stepOf': '{number} · {step}', // TODO review
  'learners.noAdviser': 'No adviser yet', // TODO review
  'learners.nothingToDo': 'Nothing to do', // TODO review
  'learners.col.learner': 'Learner', // TODO review
  'learners.col.grade': 'Grade and section', // TODO review
  'learners.col.adviser': 'Adviser', // TODO review
  'learners.col.where': 'Where they are', // TODO review
  'learners.col.status': 'Status', // TODO review
  'learners.col.next': 'Next step', // TODO review
  'learners.status.upToDate': 'Up to date', // TODO review
  'learners.status.waitCoordinator': 'With the Coordinator', // TODO review
  'learners.status.waitTeacher': 'With the teacher', // TODO review
  'learners.next.add_report': 'Add a report', // TODO review
  'learners.next.check_findings': 'Check findings', // TODO review
  'learners.next.choose_goals': 'Choose goals', // TODO review
  'learners.next.start_iep': 'Start the IEP', // TODO review
  'learners.next.continue_iep': 'Continue the IEP', // TODO review
  'learners.next.log_week': 'Log the week', // TODO review
  'learners.searchLabel': 'Search learners', // TODO review
  'learners.searchPlaceholder': 'Search by name or learner code', // TODO review
  'learners.filter.grade': 'Filter by grade', // TODO review
  'learners.filter.allGrades': 'All grades', // TODO review
  'learners.filter.adviser': 'Filter by adviser', // TODO review
  'learners.filter.allAdvisers': 'All advisers', // TODO review
  'learners.filter.step': 'Filter by step', // TODO review
  'learners.filter.anyStep': 'Any step', // TODO review
  'learners.filter.allDone': 'All steps done', // TODO review
  'learners.filter.status': 'Filter by status', // TODO review
  'learners.filter.allStatuses': 'All statuses', // TODO review
  'learners.filter.more': 'More filters', // TODO review
  'learners.filter.clear': 'Clear filters', // TODO review
  'learners.filter.section': 'Section', // TODO review
  'learners.filter.schoolYear': 'School year', // TODO review
  'learners.filter.schoolYearExample': 'School year (2026-2027)', // TODO review
  'learners.sortBy': 'Sort by', // TODO review
  'learners.sort.needsAction': 'Needs my action', // TODO review
  'learners.sort.name': 'Name', // TODO review
  'learners.loading': 'Loading learners…', // TODO review
  'learners.noMatch': 'No learners match these filters.', // TODO review
  'learners.noneEdit': 'No learners yet. Add the first one.', // TODO review
  'learners.noneRead': 'No learners are assigned to you yet.', // TODO review
  'learners.showing': 'Showing {from}–{to} of {total}', // TODO review
  'learners.sortedByNeed': 'sorted by what needs you first', // TODO review
  'learners.previous': 'Previous', // TODO review
  'learners.nextPage': 'Next', // TODO review
  'users.intro': 'Accounts and roles for everyone who uses GABAY.', // TODO review
  'users.search': 'Search users', // TODO review
  'users.searchHint': 'Search by name or email', // TODO review
  'users.role': 'Role', // TODO review
  'users.anyRole': 'All roles', // TODO review
  'users.status': 'Status', // TODO review
  'users.anyStatus': 'Any status', // TODO review
  'users.status.active': 'Active', // TODO review
  'users.status.waiting': 'Waiting', // TODO review
  'users.status.inactive': 'Inactive', // TODO review
  'users.waitingOption': 'Waiting (never signed in)', // TODO review
  'users.name': 'Name', // TODO review
  'users.lastSignIn': 'Last sign-in', // TODO review
  'users.lastSignInShort': 'Last sign-in: {when}', // TODO review
  'users.never': 'Never', // TODO review
  'users.today': 'Today', // TODO review
  'users.yesterday': 'Yesterday', // TODO review
  'users.daysAgo': '{count} days ago', // TODO review
  'users.actions': 'Actions', // TODO review
  'users.editButton': 'Edit', // TODO review
  'users.you': '(you)', // TODO review
  'users.loading': 'Loading users…', // TODO review
  'users.none': 'No users match these filters.', // TODO review
  'users.count.one': '1 user', // TODO review
  'users.count.other': '{count} users', // TODO review
  'users.created': 'Account created for {name}. Give them their email and password yourself.', // TODO review
  'users.saved': 'Saved changes to {name}.', // TODO review
  'users.fullName': 'Full name', // TODO review
  'users.email': 'School email', // TODO review
  'users.whatDo': 'What will they do in GABAY?', // TODO review
  'users.ownRole': 'You cannot change your own role.', // TODO review
  'users.ownStatus': 'You cannot deactivate your own account.', // TODO review
  'users.roleHelp.teacher': 'Logs the week for their assigned learners', // TODO review
  'users.roleHelp.sned_coordinator': 'Reports, goals, IEPs and evaluations', // TODO review
  'users.roleHelp.school_head': 'View-only overview and reports', // TODO review
  'users.roleHelp.system_admin': 'Accounts and settings. Never opens learner records.', // TODO review
  'users.password': 'Password', // TODO review
  'users.passwordHelp': 'At least 10 characters with a number. Give it to them in person or by phone.', // TODO review
  'users.resetPassword': 'Set a new password', // TODO review
  'users.resetPasswordHelp': 'Leave this blank to keep the current password. A new one signs them out everywhere.', // TODO review
  'users.typePassword': 'Their password', // TODO review
  'users.oneTime.createHelp': 'GABAY makes a one-time password when you create the account. You see it once; they choose their own when they first sign in.', // TODO review
  'users.oneTime.editHelp': 'A new one-time password signs them out everywhere. They choose their own when they sign in.', // TODO review
  'users.oneTime.make': 'Set a new password', // TODO review
  'users.oneTime.type': 'Type a password instead', // TODO review
  'users.oneTime.letGabay': 'Let GABAY make a one-time password', // TODO review
  'users.oneTime.confirmTitle': 'Set a new password for {name}?', // TODO review
  'users.oneTime.confirm': 'They are signed out everywhere. You see the new password once.', // TODO review
  'users.oneTime.title': 'Password for {name}', // TODO review
  'users.oneTime.handOver': 'Give this to them in person or by phone. It works only until they choose their own.', // TODO review
  'users.oneTime.once': 'You will not see it again. If it is lost, set a new password.', // TODO review
  'users.oneTime.copy': 'Copy', // TODO review
  'users.oneTime.copied': 'Copied.', // TODO review
  'users.oneTime.copyFailed': 'Could not copy. Select the password and copy it yourself.', // TODO review
  'users.oneTime.done': 'Done', // TODO review
  'users.oneTime.given': 'Remember to give {name} their password.', // TODO review
  'users.oneTime.pending': 'Must choose their own password', // TODO review
  'users.create': 'Create account', // TODO review
  'users.save': 'Save changes', // TODO review
  'users.saving': 'Saving…', // TODO review
  'users.cancel': 'Cancel', // TODO review
  'audit.intro.all': 'Every sign-in, change and decision, newest first.', // TODO review
  'audit.intro.records': 'Every time a learner record is opened or changed, and every decision, newest first.', // TODO review
  'audit.locked': 'Entries can\'t be edited or deleted.', // TODO review
  'audit.download': 'Download CSV', // TODO review
  'audit.downloading': 'Preparing…', // TODO review
  'audit.from': 'From', // TODO review
  'audit.to': 'To', // TODO review
  'audit.who': 'Who', // TODO review
  'audit.anyone': 'Anyone', // TODO review
  'audit.what': 'What', // TODO review
  'audit.everything': 'Everything', // TODO review
  'audit.search': 'Search', // TODO review
  'audit.searchHint': 'Name or action', // TODO review
  'audit.show': 'Show results', // TODO review
  'audit.clear': 'Clear', // TODO review
  'audit.more': 'More filters', // TODO review
  'audit.action': 'Action', // TODO review
  'audit.allActions': 'All actions', // TODO review
  'audit.recordType': 'Record type', // TODO review
  'audit.allRecords': 'All records', // TODO review
  'audit.learnerId': 'Learner ID', // TODO review
  'audit.any': 'Any', // TODO review
  'audit.loading': 'Loading…', // TODO review
  'audit.none': 'No audit entries match these filters.', // TODO review
  'audit.today': 'Today · {date}', // TODO review
  'audit.yesterday': 'Yesterday · {date}', // TODO review
  'audit.before': 'Before', // TODO review
  'audit.after': 'After', // TODO review
  'audit.changedFields': 'Changed: {fields}', // TODO review
  'audit.version': 'Matching version: {version}', // TODO review
  'audit.unusual': 'Unusual', // TODO review
  'audit.onlyLearner': 'Show only this learner', // TODO review
  'audit.details': 'Details', // TODO review
  'audit.hideDetails': 'Hide details', // TODO review
  'audit.showing': 'Showing {shown} of {total} entries', // TODO review
  'audit.showMore': 'Show {count} more', // TODO review
  'audit.someone': 'Someone', // TODO review
  'audit.aLearner': 'a learner', // TODO review
  'audit.aLearnerWithId': 'a learner (ID {id})', // TODO review
  'audit.anAccount': 'a staff member', // TODO review
  'audit.unknownEmail': 'an unknown email', // TODO review
  'audit.other': '{who}: {summary}', // TODO review
  'audit.requestId': 'Request ID', // TODO review
  'audit.browser': 'Browser', // TODO review
  'audit.ip': 'IP address', // TODO review
  'audit.role': 'Role', // TODO review
  'audit.change.status': 'Status: {value}', // TODO review
  'audit.change.role': 'Role: {value}', // TODO review
  'audit.change.school_year': 'School year: {value}', // TODO review
  'audit.change.grade_level': 'Grade: {value}', // TODO review
  'audit.category.auth': 'Sign-in', // TODO review
  'audit.category.admin': 'Account', // TODO review
  'audit.category.settings': 'Settings', // TODO review
  'audit.category.access': 'Viewed', // TODO review
  'audit.category.change': 'Changed', // TODO review
  'audit.category.approval': 'Approval', // TODO review
  'audit.category.ai': 'Suggestion', // TODO review
  'audit.filter.auth': 'Sign-ins', // TODO review
  'audit.filter.admin': 'Accounts and settings', // TODO review
  'audit.filter.access': 'Records opened', // TODO review
  'audit.filter.change': 'Changes to records', // TODO review
  'audit.filter.approval': 'Approvals', // TODO review
  'audit.filter.ai': 'GABAY suggestions', // TODO review
  'audit.say.auth.login': '{who} signed in', // TODO review
  'audit.say.auth.login_failed': 'Failed sign-in for {email}', // TODO review
  'audit.say.auth.login_throttled': 'Too many failed sign-ins for {email}. The account was locked for a while.', // TODO review
  'audit.say.auth.logout': '{who} signed out', // TODO review
  'audit.say.auth.refresh': '{who} chose to stay signed in', // TODO review
  'audit.say.auth.password_changed': '{who} changed their own password', // TODO review
  'audit.say.user.create': '{who} created an account for {account}', // TODO review
  'audit.say.user.update': '{who} changed the account of {account}', // TODO review
  'audit.say.user.password_reset': '{who} set a new password for {account}', // TODO review
  'audit.say.learner.create': '{who} added {learner}', // TODO review
  'audit.say.learner.view': '{who} opened the profile of {learner}', // TODO review
  'audit.say.learner.update': '{who} changed the profile of {learner}', // TODO review
  'audit.say.learner.assign': '{who} assigned a teacher to {learner}', // TODO review
  'audit.say.learner.unassign': '{who} removed a teacher from {learner}', // TODO review
  'audit.say.learner.rollover': '{who} moved {learner} to the new school year', // TODO review
  'audit.say.learner.rollover.graduated': '{who} marked {learner} as graduated', // TODO review
  'audit.say.assessment.create': '{who} added a report for {learner}', // TODO review
  'audit.say.assessment.status': '{who} changed the status of a report for {learner}', // TODO review
  'audit.say.document.upload': '{who} uploaded a report file for {learner}', // TODO review
  'audit.say.document.view': '{who} opened a report file of {learner}', // TODO review
  'audit.say.document.download': '{who} downloaded a report file of {learner}', // TODO review
  'audit.say.document.delete': '{who} deleted a report file of {learner}', // TODO review
  'audit.say.ocr.process': '{who} started reading a report for {learner}', // TODO review
  'audit.say.ocr.view': '{who} opened the text of a report for {learner}', // TODO review
  'audit.say.ocr.page_edit': '{who} corrected the text of a report for {learner}', // TODO review
  'audit.say.extraction.run': '{who} asked GABAY to look for findings in a report for {learner}', // TODO review
  'audit.say.extraction.run.auto': 'GABAY looked for findings in a report for {learner}', // TODO review
  'audit.say.extraction.refresh': 'GABAY looked for findings again in a report for {learner}', // TODO review
  'audit.say.extraction.copy': '{who} started a new draft of the findings for {learner}', // TODO review
  'audit.say.extraction.approve': '{who} approved the findings for {learner}', // TODO review
  'audit.say.extraction.discard': '{who} discarded a draft of the findings for {learner}', // TODO review
  'audit.say.finding.add': '{who} added a finding for {learner}', // TODO review
  'audit.say.finding.edit': '{who} changed a finding for {learner}', // TODO review
  'audit.say.finding.delete': '{who} deleted a finding for {learner}', // TODO review
  'audit.say.finding.reorder': '{who} changed the order of the findings for {learner}', // TODO review
  'audit.say.matching.run': 'GABAY suggested goals for {learner}, asked by {who}', // TODO review
  'audit.say.recommendation.accept': '{who} accepted a suggested goal for {learner}', // TODO review
  'audit.say.recommendation.accept_strong': '{who} accepted all strong matches for {learner}', // TODO review
  'audit.say.recommendation.edit': '{who} changed an accepted goal for {learner}', // TODO review
  'audit.say.recommendation.reject': '{who} set aside a suggested goal for {learner}', // TODO review
  'audit.say.recommendation.reset': '{who} undid a decision about a suggested goal for {learner}', // TODO review
  'audit.say.recommendation.manual_add': '{who} chose a goal for {learner} without a suggestion', // TODO review
  'audit.say.recommendation.manual_remove': '{who} removed a goal they chose for {learner}', // TODO review
  'audit.say.iep.create': '{who} started an IEP for {learner}', // TODO review
  'audit.say.iep.update': '{who} changed the IEP of {learner}', // TODO review
  'audit.say.iep.import': '{who} brought findings and goals into the IEP of {learner}', // TODO review
  'audit.say.iep.discard': '{who} discarded an IEP draft for {learner}', // TODO review
  'audit.say.iep.finalize': '{who} finalized the IEP of {learner}', // TODO review
  'audit.say.iep.amend': '{who} started an amendment to the IEP of {learner}', // TODO review
  'audit.say.iep.download': '{who} downloaded the IEP of {learner}', // TODO review
  'audit.say.iep.finding_add': '{who} added a finding to the IEP of {learner}', // TODO review
  'audit.say.iep.finding_edit': '{who} changed a finding in the IEP of {learner}', // TODO review
  'audit.say.iep.finding_delete': '{who} deleted a finding from the IEP of {learner}', // TODO review
  'audit.say.iep.finding_reorder': '{who} changed the order of the findings in the IEP of {learner}', // TODO review
  'audit.say.iep.goal_add': '{who} added a goal to the IEP of {learner}', // TODO review
  'audit.say.iep.goal_edit': '{who} changed a goal in the IEP of {learner}', // TODO review
  'audit.say.iep.goal_delete': '{who} deleted a goal from the IEP of {learner}', // TODO review
  'audit.say.iep.goal_reorder': '{who} changed the order of the goals in the IEP of {learner}', // TODO review
  'audit.say.ilaw.create': '{who} logged an activity for {learner}', // TODO review
  'audit.say.ilaw.update': '{who} changed a logged activity for {learner}', // TODO review
  'audit.say.ilaw.delete': '{who} deleted a logged activity for {learner}', // TODO review
  'audit.say.ilaw.suggest': 'GABAY suggested goals again for an activity of {learner}, asked by {who}', // TODO review
  'audit.say.ilaw.link_confirm': '{who} confirmed the goal of an activity for {learner}', // TODO review
  'audit.say.ilaw.link_manual': '{who} chose the goal of an activity for {learner}', // TODO review
  'audit.say.ilaw.link_reject': '{who} set aside a suggested goal for an activity of {learner}', // TODO review
  'audit.say.ilaw.link_change': '{who} changed the goal of an activity for {learner}', // TODO review
  'audit.say.ilaw.link_reset': '{who} undid a decision about the goal of an activity for {learner}', // TODO review
  'audit.say.progress.create': '{who} recorded progress for {learner}', // TODO review
  'audit.say.progress.update': '{who} changed a progress record for {learner}', // TODO review
  'audit.say.progress.delete': '{who} deleted a progress record for {learner}', // TODO review
  'audit.say.evaluation.preview': '{who} looked at what would be sent to the AI for {learner}', // TODO review
  'audit.say.evaluation.ai_generate': '{who} asked the AI to draft the evaluation of {learner}', // TODO review
  'audit.say.evaluation.manual': '{who} started the evaluation of {learner}', // TODO review
  'audit.say.evaluation.update': '{who} changed the evaluation of {learner}', // TODO review
  'audit.say.evaluation.finalize': '{who} finalized the evaluation of {learner}', // TODO review
  'audit.say.evaluation.discard': '{who} discarded an evaluation draft for {learner}', // TODO review
  'audit.say.evaluation.download': '{who} downloaded the year-end evaluation of {learner}', // TODO review
  'audit.say.goal.create': '{who} added a goal to the goal bank', // TODO review
  'audit.say.goal.import': '{who} imported goals into the goal bank from a spreadsheet', // TODO review
  'audit.say.settings.update': '{who} changed the school settings', // TODO review
  'audit.say.template.create': '{who} saved an activity template', // TODO review
  'audit.say.template.update': '{who} changed an activity template', // TODO review
  'audit.say.template.delete': '{who} deleted an activity template', // TODO review
  'audit.say.goal.update': '{who} changed a goal in the goal bank', // TODO review
  'audit.say.goal.activate': '{who} activated a goal in the goal bank', // TODO review
  'audit.say.goal.archive': '{who} archived a goal in the goal bank', // TODO review
  'audit.say.goal.delete': '{who} deleted a goal from the goal bank', // TODO review
  'audit.say.goals.reindex': '{who} refreshed the goal bank so GABAY can suggest from it', // TODO review
  'audit.say.taxonomy.domain_create': '{who} added an area to the goal bank', // TODO review
  'audit.say.taxonomy.domain_update': '{who} changed an area in the goal bank', // TODO review
  'audit.say.taxonomy.skill_create': '{who} added a skill to the goal bank', // TODO review
  'audit.say.taxonomy.skill_update': '{who} changed a skill in the goal bank', // TODO review
  'audit.say.school_year.create': '{who} set up a school year', // TODO review
  'audit.say.school_year.update': '{who} changed the dates of a school year', // TODO review
  'audit.say.school_year.make_current': '{who} set the current school year', // TODO review
  'audit.say.school_year.rollover': '{who} started the new school year', // TODO review
  'audit.say.analytics.drilldown': '{who} opened a list of learners from Analytics', // TODO review
  'audit.say.audit.export': '{who} downloaded the audit log', // TODO review
  'users.add': 'Add a user', // TODO review
  'users.new': 'Add a user', // TODO review
  'users.edit': 'Edit {name}', // TODO translate
  'login.title': 'Sign in to GABAY', // TODO translate
  'login.intro': 'Use the email your school gave you.', // TODO review
  'login.email': 'Email', // TODO translate
  'login.password': 'Password', // TODO translate
  'login.signIn': 'Sign in', // TODO translate
  'login.signingIn': 'Signing in…', // TODO translate
  'login.promise': 'Plan, track and review IEPs in one place.', // TODO review
  'login.promise.first': 'See what needs you first, as soon as you sign in', // TODO review
  'login.promise.quick': 'Log a learner\'s week in about a minute, even on a phone', // TODO review
  'login.promise.decide': 'GABAY only suggests. You decide every goal and every word.', // TODO review
  'login.accounts': 'For SNED staff. Accounts are made by your System Administrator.', // TODO review
  'login.help': 'Forgot your password? Ask your System Administrator to reset it. There is no sign-up page: accounts are made for you.', // TODO review
  'login.show': 'Show', // TODO review
  'login.hide': 'Hide', // TODO review
  'login.showPassword': 'Show password', // TODO review
  'login.hidePassword': 'Hide password', // TODO review
  'login.expired': 'You were signed out because your session ended. Sign in to continue.', // TODO review
  'login.expiredSaved': 'You were signed out because your session ended. Your draft was saved. Sign in to pick up where you left off.', // TODO review
  'session.ending.one': 'You\'ll be signed out in 1 minute.', // TODO review
  'session.ending.other': 'You\'ll be signed out in {count} minutes.', // TODO review
  'session.saved': 'Anything you typed is saved.', // TODO review
  'session.saveFirst': 'Save your work, or stay signed in.', // TODO review
  'session.failed': 'We couldn\'t reach the server. Check your connection and try again.', // TODO review
  'session.stay': 'Stay signed in', // TODO review
  'noAccess.message': "You don't have access to that page.", // TODO review
  'notify.title': 'Notifications', // TODO review
  'notify.count.one': '1 new', // TODO review
  'notify.count.other': '{count} new', // TODO review
  'notify.new': 'New', // TODO review
  'notify.announce.one': 'You have 1 new notification.', // TODO review
  'notify.announce.other': 'You have {count} new notifications.', // TODO review
  'notify.markAll': 'Mark all as read', // TODO review
  'notify.close': 'Close notifications', // TODO review
  'notify.none': 'Nothing here yet. GABAY tells you here when a report is read, an IEP is finalized, a goal falls behind or an annual review is near.', // TODO review
  'notify.latest': 'Showing the latest {count}.', // TODO review
  'notify.report_ready': '{name}\'s report is ready to check', // TODO review
  'notify.report_failed': '{name}\'s report could not be read. Open it to try again.', // TODO review
  'notify.iep_finalized': '{name}\'s IEP was finalized', // TODO review
  'notify.goal_behind': '{name}\'s goal {goal} is falling behind', // TODO review
  'notify.review_due': '{name}\'s annual IEP review is on {date}', // TODO review
  'notify.account_unused': '{name} has not signed in yet, a week after the account was made', // TODO review
  'password.intro': 'Any other device where you\'re signed in will be signed out. This one stays signed in.', // TODO review
  'password.current': 'Current password', // TODO review
  'password.new': 'New password', // TODO review
  'password.firstTitle': 'Choose your own password', // TODO review
  'password.firstIntro': 'You signed in with a one-time password from the Administrator. Choose your own to start using GABAY.', // TODO review
  'password.given': 'The password you were given', // TODO review
  'password.own': 'Your own password', // TODO review
  'password.firstSave': 'Save my password', // TODO review
  'password.changed': 'Password changed. You\'re still signed in on this device; other devices are signed out.', // TODO review
  'password.signInAgain': 'Password changed. Please sign in with your new password.', // TODO review
  'password.firstDone': 'Password saved. You\'re signed in with your own password now.', // TODO review
  'password.rules': 'Password rules', // TODO review
  'password.rule.length.one': 'At least {count} characters', // TODO review
  'password.rule.length.other': 'At least {count} characters', // TODO review
  'password.rule.number': 'Has a number', // TODO review
  'password.rule.different': 'Not the same as your current password', // TODO review
  'password.met': 'done', // TODO review
  'password.notMet': 'not yet', // TODO review
  'password.fixRules': 'Follow the rules below.', // TODO review
  'password.again': 'Type the new password again', // TODO review
  'password.mismatch': 'The two new passwords don\'t match yet.', // TODO review
  'eval.title': 'Year-end evaluation', // TODO review
  'eval.finalizeTitle': 'Finalize this evaluation?', // TODO review
  'eval.finalized': 'Evaluation finalized.', // TODO review
  'eval.finalizedBy': 'Finalized {date} by {name}', // TODO review
  'eval.download': 'Download DOCX', // TODO review
  'eval.downloading': 'Preparing the file…', // TODO review
  'eval.finishFirst': 'Finish the checklist first', // TODO review
  'eval.notSaved': 'Your latest changes are not saved yet. Try again.', // TODO review
  'eval.statusDraft': 'Draft', // TODO review
  'eval.statusFinalized': 'Finalized', // TODO review
  'eval.startedManual': 'GABAY started this draft from the year\'s records: {records}. The records behind each goal are listed under it.', // TODO review
  'eval.startedAi': 'AI wrote this draft from the year\'s records, without names: {records}. Check every paragraph against its records before finalizing.', // TODO review
  'eval.count.goals.one': '1 goal', // TODO review
  'eval.count.goals.other': '{count} goals', // TODO review
  'eval.count.progress.one': '1 progress record', // TODO review
  'eval.count.progress.other': '{count} progress records', // TODO review
  'eval.count.activities.one': '1 logged activity', // TODO review
  'eval.count.activities.other': '{count} logged activities', // TODO review
  'eval.count.grades.one': '1 grade', // TODO review
  'eval.count.grades.other': '{count} grades', // TODO review
  'eval.summary': 'Overall summary', // TODO review
  'eval.summaryHint': 'How did the year go for {name}? Two or three sentences are enough.', // TODO review
  'eval.goals': 'Progress on each goal', // TODO review
  'eval.goalNumber': 'Goal {number}', // TODO review
  'eval.goalHeading': 'Goal {number} · {area}', // TODO review
  'eval.ended': 'Ended at', // TODO review
  'eval.needsWords': 'Needs your words', // TODO review
  'eval.written': 'Written', // TODO review
  'eval.rating': 'Rating', // TODO review
  'eval.ratingOf': 'Rating for goal {number}', // TODO review
  'eval.narrativeOf': 'Narrative for goal {number}', // TODO review
  'eval.narrativeHint': 'What did you see {name} do this year?', // TODO review
  'eval.nothingLogged': 'No progress was logged for this goal this school year, so GABAY didn\'t write anything. Add what you observed.', // TODO review
  'eval.replaceMarker': 'Replace the words in [brackets] with what you saw.', // TODO review
  'eval.aiParagraph': 'AI draft – check before finalizing', // TODO review
  'eval.recordsOf': 'Records behind {part}', // TODO review
  'eval.showRecords': 'Show what these records say', // TODO review
  'eval.hideRecords': 'Hide what these records say', // TODO review
  'eval.moreRecords': '+{count} more', // TODO review
  'eval.week': 'Week {week}', // TODO review
  'eval.kind.probe': 'Data probe', // TODO review
  'eval.kind.work_sample': 'Work sample', // TODO review
  'eval.kind.test': 'Test', // TODO review
  'eval.kind.observation': 'Observation', // TODO review
  'eval.kind.grade': 'Grade', // TODO review
  'eval.kind.log': 'Log', // TODO review
  'eval.kind.finding': 'Report finding', // TODO review
  'eval.strengths': 'Strengths', // TODO review
  'eval.recommendations': 'Recommendations for next school year', // TODO review
  'eval.noneYet': 'None yet.', // TODO review
  'eval.add': 'Add', // TODO review
  'eval.remove': 'Remove', // TODO review
  'eval.ready': 'Ready to finalize?', // TODO review
  'eval.left.one': '1 thing left', // TODO review
  'eval.left.other': '{count} things left', // TODO review
  'eval.allDone': 'Everything is written.', // TODO review
  'eval.summaryDone': 'Overall summary written', // TODO review
  'eval.summaryOpen': 'Overall summary needs your words', // TODO review
  'eval.goalsDone.one': 'Goal {list} written', // TODO review
  'eval.goalsDone.other': 'Goals {list} written', // TODO review
  'eval.goalOpen': 'Goal {number} needs your words', // TODO review
  'eval.coordinatorFinalizes': 'The SNED Coordinator finalizes the evaluation.', // TODO review
  'eval.discard': 'Discard draft', // TODO review
  'eval.discardTitle': 'Discard this draft?', // TODO review
  'eval.discardConfirm': 'Everything written in it is deleted and cannot be brought back. The progress records stay.', // TODO review
  'eval.aiTitle': 'Write with AI', // TODO review
  'eval.aiOff': 'Off for now. It turns on after it has been checked for accuracy. When it\'s on, you\'ll see exactly what is sent first, and every AI paragraph is marked “AI draft”.', // TODO review
  'eval.aiNotSetUp': 'Turned on, but not set up yet. Ask the System Administrator.', // TODO review
  'eval.aiOn': 'AI can write the first draft from the year\'s records. You see exactly what is sent first. To use it here, discard this draft, then choose “Write with AI” in the learner\'s Evaluations tab.', // TODO review
  'eval.aiUsed': 'AI wrote the first version of this draft. Each of its paragraphs is marked until you finalize.', // TODO review
  'eval.aiFailed': 'The AI draft could not be used ({reason}). GABAY started a draft from the year\'s records instead.', // TODO review
  'eval.reviewNotes': 'Review notes: {notes}', // TODO review
  'eval.theLearner': 'the learner', // TODO review
  'eval.history': 'Evaluation history', // TODO review
  'eval.madeByAi': 'Drafted by AI ({model}, instructions {version}) on {when}, asked by {name}.', // TODO review
  'eval.madeByHand': 'Started on {when} by {name}.', // TODO review
  'eval.fromNumbers': 'From the numbers:', // TODO review
  'eval.writeWithAi': 'Write with AI…', // TODO review
  'confirm.cancel': 'Cancel', // TODO review
  'confirm.cannotUndo': 'This cannot be undone.', // TODO review
  'confirm.reread.title': 'Read the report again?', // TODO review
  'confirm.reread.body': 'The current text and any corrections will be replaced.', // TODO review
  'confirm.reread.ok': 'Read again', // TODO review
  'confirm.removeDoc.title': 'Remove {name}?', // TODO review
  'confirm.removeDoc.body': 'The assessment goes back to Draft.', // TODO review
  'confirm.done.title': 'Mark this report as done?', // TODO review
  'confirm.done.body': 'Its document can no longer be removed.', // TODO review
  'confirm.done.ok': 'Mark as done', // TODO review
  'confirm.reopen.title': 'Reopen this report for checking?', // TODO review
  'confirm.reopen.body': 'It can be changed again until it is marked as done.', // TODO review
  'confirm.reopen.ok': 'Reopen', // TODO review
  'confirm.deleteGoal.title': 'Delete this draft goal?', // TODO review
  'confirm.deleteGoal.body': 'It is deleted for good.', // TODO review
  'confirm.deleteGoal.ok': 'Delete goal', // TODO review
  'confirm.finalizeIep.title': 'Finalize this IEP?', // TODO review
  'confirm.finalizeIep.body': 'It becomes read-only; later changes need an amendment.', // TODO review
  'confirm.finalizeIep.ok': 'Finalize IEP', // TODO review
  'confirm.discardIep.title': 'Discard this draft IEP?', // TODO review
  'confirm.discardIep.ok': 'Discard draft', // TODO review
  'confirm.deleteActivity.title': 'Delete this activity entry?', // TODO review
  'confirm.removeManual.title': 'Remove this goal?', // TODO review
  'confirm.removeManual.body': 'You added it yourself, and you can add it again later.', // TODO review
  'confirm.deletePoint.title': 'Delete the data point of {date}?', // TODO review
  'eval.finalize': 'Finalize evaluation', // TODO review
  'eval.finalizeConfirm': 'Nobody can change it after this. The School Head can open it.', // TODO review

  'status.failed': 'Couldn\'t read this file. Try again.', // TODO translate
  'status.behind': 'Behind', // TODO translate
  'shell.home': 'GABAY home', // TODO translate
  'shell.openMenu': 'Open menu', // TODO translate
  'shell.closeMenu': 'Close menu', // TODO translate
  'shell.shortcuts': 'Shortcuts', // TODO translate
  'focus.back': 'Back', // TODO translate
}

export default fil
