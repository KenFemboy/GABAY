import { Navigate, Route, Routes as ReactRoutes } from 'react-router-dom'

import ProtectedRoute, { CHOOSE_PASSWORD_PATH } from '../auth/ProtectedRoute'
import { ROLES } from '../auth/roles'
import ChangePasswordPage from '../features/auth/ChangePasswordPage'
import LoginPage from '../features/auth/LoginPage'
import HealthPage from '../features/admin/HealthPage'
import RolloverPage from '../features/admin/RolloverPage'
import SchoolYearPage from '../features/admin/SchoolYearPage'
import AnalyticsPage from '../features/analytics/AnalyticsPage'
import AuditPage from '../features/audit/AuditPage'
import AddReportPage from '../features/assessments/AddReportPage'
import { REPORT_UPLOADER_ROLES } from '../features/assessments/constants'
import { AUDIT_ROLES } from '../features/audit/format'
import { ANALYTICS_ROLES } from '../features/analytics/constants'
import DrilldownPage from '../features/analytics/DrilldownPage'
import RedirectToCheck from '../features/review/RedirectToCheck'
import ReviewScreenPage from '../features/review/ReviewScreen'
import QuickLogPage from '../features/quicklog/QuickLogPage'
import HelpPage from '../features/help/HelpPage'
import HomePage from '../features/home/HomePage'
import { GOAL_MANAGER_ROLES, GOAL_READER_ROLES } from '../features/goals/constants'
import GoalRecommendationsPage from '../features/matching/GoalRecommendationsPage'
import IepBuilderPage from '../features/iep/IepBuilderPage'
import EvaluationEditorPage from '../features/evaluations/EvaluationEditor'
import GoalBankPage from '../features/goals/GoalBankPage'
import GoalImportPage from '../features/goals/GoalImportPage'
import { LEARNER_EDITOR_ROLES, LEARNER_READER_ROLES } from '../features/learners/constants'
import LearnerProfilePage from '../features/learners/LearnerProfilePage'
import LearnersPage from '../features/learners/LearnersPage'
import NewLearnerPage from '../features/learners/NewLearnerPage'
import AttentionPage from '../features/progress/AttentionPage'
import { ATTENTION_VIEWER_ROLES } from '../features/progress/constants'
import UsersPage from '../features/users/UsersPage'
import AuthLayout from '../layouts/AuthLayout'
import AppShell from '../layouts/AppShell'
import NotFoundPage from '../shared/components/NotFoundPage'

export default function Routes() {
  return (
    <ReactRoutes>
      <Route element={<AuthLayout />} path="/login">
        <Route element={<LoginPage />} index />
      </Route>

      <Route element={<ProtectedRoute />}>
        {/* First sign-in with a one-time password (Phase 6): nothing else until it is changed. */}
        <Route element={<AuthLayout />}>
          <Route element={<ChangePasswordPage firstSignIn />} path={CHOOSE_PASSWORD_PATH} />
        </Route>

        {/* One task, no sidebar (FocusLayout). */}
        <Route element={<ProtectedRoute roles={LEARNER_READER_ROLES} />}>
          <Route element={<QuickLogPage />} path="/learners/:learnerId/log" />
          <Route element={<EvaluationEditorPage />} path="/learners/:learnerId/evaluations/:evaluationId" />
        </Route>

        <Route element={<AppShell />}>
          <Route element={<HomePage />} path="/dashboard" />
          <Route element={<ChangePasswordPage />} path="/account/password" />
          <Route element={<HelpPage />} path="/help" />

          <Route element={<ProtectedRoute roles={LEARNER_READER_ROLES} />}>
            <Route element={<LearnersPage />} path="/learners" />
            <Route element={<LearnerProfilePage />} path="/learners/:learnerId" />
            <Route element={<ReviewScreenPage />} path="/learners/:learnerId/assessments/:assessmentId/check" />
            <Route element={<RedirectToCheck />} path="/learners/:learnerId/assessments/:assessmentId/review" />
            <Route element={<RedirectToCheck />} path="/learners/:learnerId/assessments/:assessmentId/analysis" />
            <Route element={<GoalRecommendationsPage />} path="/learners/:learnerId/goals" />
            <Route element={<IepBuilderPage />} path="/learners/:learnerId/ieps/:iepId" />
          </Route>

          <Route element={<ProtectedRoute roles={LEARNER_EDITOR_ROLES} />}>
            <Route element={<NewLearnerPage />} path="/learners/new" />
          </Route>

          <Route element={<ProtectedRoute roles={REPORT_UPLOADER_ROLES} />}>
            <Route element={<AddReportPage />} path="/learners/:learnerId/reports/new" />
          </Route>

          <Route element={<ProtectedRoute roles={ANALYTICS_ROLES} />}>
            <Route element={<AnalyticsPage />} path="/analytics" />
            <Route element={<DrilldownPage />} path="/analytics/drilldown" />
          </Route>

          <Route element={<ProtectedRoute roles={ATTENTION_VIEWER_ROLES} />}>
            <Route element={<AttentionPage />} path="/progress/attention" />
          </Route>

          <Route element={<ProtectedRoute roles={GOAL_READER_ROLES} />}>
            <Route element={<GoalBankPage />} path="/goals" />
          </Route>
          <Route element={<ProtectedRoute roles={GOAL_MANAGER_ROLES} />}>
            <Route element={<GoalImportPage />} path="/goals/import" />
          </Route>

          <Route element={<ProtectedRoute roles={AUDIT_ROLES} />}>
            <Route element={<AuditPage />} path="/admin/audit" />
          </Route>

          <Route element={<ProtectedRoute roles={[ROLES.SYSTEM_ADMIN]} />}>
            <Route element={<UsersPage />} path="/admin/users" />
            <Route element={<HealthPage />} path="/admin/health" />
          </Route>

          <Route element={<ProtectedRoute roles={[ROLES.SYSTEM_ADMIN, ROLES.SNED_COORDINATOR]} />}>
            <Route element={<SchoolYearPage />} path="/admin/school-year" />
            <Route element={<RolloverPage />} path="/admin/school-year/rollover" />
          </Route>
        </Route>
      </Route>

      <Route element={<Navigate replace to="/dashboard" />} path="/" />
      <Route element={<NotFoundPage />} path="*" />
    </ReactRoutes>
  )
}
