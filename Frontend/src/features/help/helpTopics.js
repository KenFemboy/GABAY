import { matchPath } from 'react-router-dom'

import { ALL_ROLES, ROLES } from '../../auth/roles'

const { SYSTEM_ADMIN: ADMIN, SNED_COORDINATOR: COORD, TEACHER, SCHOOL_HEAD: HEAD } = ROLES
const READERS = [COORD, HEAD, TEACHER]

/**
 * Help for each page (missing features, phase 5). The words are in the i18n files:
 * help.topic.<key>.title, .purpose and .step.1 … .step.<steps>. `statuses` lists the status
 * labels the page shows; their meanings are help.status.<name>. The first topic whose path
 * matches the address is shown; more specific paths come first.
 */
export const HELP_TOPICS = [
  { key: 'home', paths: ['/dashboard'], steps: 3, roles: ALL_ROLES },
  { key: 'learners', paths: ['/learners'], steps: 3, roles: READERS, statuses: ['check', 'reading', 'not_started', 'waitCoordinator', 'waitTeacher', 'upToDate'] },
  { key: 'newLearner', paths: ['/learners/new'], steps: 2, roles: [COORD] },
  { key: 'addReport', paths: ['/learners/:learnerId/reports/new'], steps: 3, roles: [COORD], statuses: ['reading', 'check'] },
  { key: 'check', paths: ['/learners/:learnerId/assessments/:assessmentId/check'], steps: 4, roles: READERS },
  { key: 'chooseGoals', paths: ['/learners/:learnerId/goals'], steps: 3, roles: READERS },
  { key: 'iep', paths: ['/learners/:learnerId/ieps/:iepId'], steps: 4, roles: READERS },
  { key: 'logWeek', paths: ['/learners/:learnerId/log'], steps: 4, roles: READERS },
  { key: 'evaluation', paths: ['/learners/:learnerId/evaluations/:evaluationId'], steps: 4, roles: READERS },
  { key: 'learner', paths: ['/learners/:learnerId'], steps: 3, roles: READERS, statuses: ['done', 'check', 'reading', 'not_started'] },
  { key: 'goalBank', paths: ['/goals'], steps: 3, roles: READERS },
  { key: 'goalImport', paths: ['/goals/import'], steps: 3, roles: [COORD] },
  { key: 'alerts', paths: ['/progress/attention'], steps: 2, roles: [COORD, HEAD] },
  { key: 'analytics', paths: ['/analytics', '/analytics/drilldown'], steps: 2, roles: READERS },
  { key: 'users', paths: ['/admin/users'], steps: 3, roles: [ADMIN] },
  { key: 'audit', paths: ['/admin/audit'], steps: 3, roles: [ADMIN, COORD] },
  { key: 'schoolYear', paths: ['/admin/school-year', '/admin/school-year/rollover'], steps: 4, roles: [ADMIN, COORD] },
  { key: 'health', paths: ['/admin/health'], steps: 2, roles: [ADMIN] },
  { key: 'password', paths: ['/account/password'], steps: 2, roles: ALL_ROLES },
]

/** Shown where no page topic matches (for example on the Help page itself). */
export const GENERAL_TOPIC = { key: 'general', paths: [], steps: 3, roles: ALL_ROLES }

/** Label key for each status name used in `statuses`. */
export const STATUS_LABELS = {
  check: 'status.check',
  reading: 'status.reading',
  not_started: 'status.not_started',
  done: 'status.done',
  waitCoordinator: 'learners.status.waitCoordinator',
  waitTeacher: 'learners.status.waitTeacher',
  upToDate: 'learners.status.upToDate',
}

/** The glossary terms of the Term component (term.<key> and term.<key>.def). */
export const TERM_KEYS = ['iep', 'ilaw', 'baseline', 'target', 'aimLine', 'presentLevel']

export function topicFor(pathname, role) {
  return HELP_TOPICS.find((topic) => topic.roles.includes(role) && topic.paths.some((path) => matchPath({ path, end: true }, pathname)))
    ?? GENERAL_TOPIC
}

export const topicsFor = (role) => HELP_TOPICS.filter((topic) => topic.roles.includes(role))
