import { CalendarRange, ChartColumn, HeartPulse, House, Library, ScrollText, TrendingDown, UserRound, Users } from 'lucide-react'

import { ALL_ROLES, ROLES } from '../auth/roles'
import { ANALYTICS_ROLES } from '../features/analytics/constants'
import { AUDIT_ROLES } from '../features/audit/format'
import { GOAL_READER_ROLES } from '../features/goals/constants'
import { LEARNER_READER_ROLES } from '../features/learners/constants'
import { ATTENTION_VIEWER_ROLES } from '../features/progress/constants'

/**
 * Sidebar entries. Items the current user's role cannot use are hidden.
 * `mobile: true` items also appear in the phone bottom bar (at most 4 per role).
 */
export const NAV_ITEMS = [
  { to: '/dashboard', label: 'Home', labelKey: 'nav.home', icon: House, roles: ALL_ROLES, mobile: true },
  { to: '/learners', label: 'Learners', labelKey: 'nav.learners', icon: UserRound, roles: LEARNER_READER_ROLES, mobile: true },
  { to: '/goals', label: 'Goal bank', labelKey: 'nav.goals', icon: Library, roles: GOAL_READER_ROLES },
  { to: '/progress/attention', label: 'Progress alerts', labelKey: 'nav.alerts', icon: TrendingDown, roles: ATTENTION_VIEWER_ROLES, mobile: true },
  { to: '/analytics', label: 'Analytics', labelKey: 'nav.analytics', icon: ChartColumn, roles: ANALYTICS_ROLES, mobile: true },
  { to: '/admin/audit', label: 'Audit log', labelKey: 'nav.audit', icon: ScrollText, roles: AUDIT_ROLES },
  { to: '/admin/school-year', label: 'School year', labelKey: 'nav.schoolYear', icon: CalendarRange, roles: [ROLES.SYSTEM_ADMIN, ROLES.SNED_COORDINATOR] },
  { to: '/admin/users', label: 'Users', labelKey: 'nav.users', icon: Users, roles: [ROLES.SYSTEM_ADMIN], mobile: true },
  { to: '/admin/health', label: 'System health', labelKey: 'nav.health', icon: HeartPulse, roles: [ROLES.SYSTEM_ADMIN], mobile: true },
]

/** Nav items for one role. */
export const navItemsFor = (role) => NAV_ITEMS.filter((item) => item.roles.includes(role))
