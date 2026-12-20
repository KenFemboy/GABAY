# GABAY screen mockups (December 2026)

Reference screens for the UI update. Plain HTML with inline styles; open in a browser or read the markup.
The `support.js` script, `<x-dc>` wrapper and `data-dc-script` block are mockup plumbing, not app code.
Words and rules follow docs/FRONTEND_DESIGN_GUIDE.txt; colors match the Stage 17 tokens in Frontend/src/index.css.
All names and numbers are sample data.

| File | Screen | Repo screen |
| --- | --- | --- |
| Main.dc.html | Coordinator home | features/home/HomePage.jsx |
| SchoolHead.dc.html | School Head home (view only) | features/home/HomePage.jsx, features/analytics |
| TeacherHome.dc.html | Teacher home, phone | features/home/HomePage.jsx |
| Learner.dc.html | Learner profile + tracker | features/learners/LearnerProfilePage.jsx |
| AddAssessment.dc.html | Add a report | features/assessments/AssessmentForm.jsx, DocumentUpload.jsx |
| Review.dc.html | Check what GABAY found | features/review/ReviewScreen.jsx |
| Goals.dc.html | Choose goals | features/matching/GoalRecommendationsPage.jsx |
| IEP.dc.html | IEP builder | features/iep/IepBuilderPage.jsx |
| ILAW.dc.html | Log the week, phone | features/quicklog/QuickLogPage.jsx |
| GoalProgress.dc.html | Goal progress, phone | features/progress/ProgressTab.jsx |
| SignIn.dc.html | Sign in | features/auth/LoginPage.jsx |
| ChangePassword.dc.html | Change password + session warning | features/auth/ChangePasswordPage.jsx |
| AdminUsers.dc.html | Admin home + users | features/home/HomePage.jsx, features/users |
| AuditLog.dc.html | Audit log | features/audit/AuditPage.jsx |
| LearnerList.dc.html | Learner list | features/learners/LearnersPage.jsx |
| LearnerForm.dc.html | Add a learner | features/learners/LearnerForm.jsx |
| GoalBank.dc.html | Goal bank | features/goals/GoalBankPage.jsx, GoalForm.jsx |
| Evaluation.dc.html | Year-end evaluation | features/evaluations/EvaluationEditor.jsx |
| CoordPhone.dc.html | Coordinator home, phone | features/home/HomePage.jsx |
| LearnerPhone.dc.html | Learner profile, phone | features/learners/LearnerProfilePage.jsx |
