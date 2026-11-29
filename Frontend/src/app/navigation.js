import { ALL_ROLES, ROLES } from '../auth/roles'
import { ANALYTICS_ROLES } from '../features/analytics/constants'
import { AUDIT_ROLES } from '../features/audit/format'
import { GOAL_READER_ROLES } from '../features/goals/constants'
import { LEARNER_READER_ROLES } from '../features/learners/constants'
import { ATTENTION_VIEWER_ROLES } from '../features/progress/constants'

/**
 * Sidebar entries. Each later stage adds its module here with the roles that
 * may use it; items the current user's role cannot access are hidden.
 */
export const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', roles: ALL_ROLES },
  { to: '/learners', label: 'Learners', roles: LEARNER_READER_ROLES },
  { to: '/goals', label: 'Goal bank', roles: GOAL_READER_ROLES },
  { to: '/progress/attention', label: 'Progress alerts', roles: ATTENTION_VIEWER_ROLES },
  { to: '/analytics', label: 'Analytics', roles: ANALYTICS_ROLES },
  { to: '/admin/audit', label: 'Audit log', roles: AUDIT_ROLES },
  { to: '/admin/users', label: 'Users', roles: [ROLES.SYSTEM_ADMIN] },
]
