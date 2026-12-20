import { ROLES } from '../../auth/roles'

/** The five journey steps, in order (same keys as journey_service in the backend). */
export const STEP_KEYS = ['report', 'findings', 'goals', 'iep', 'tracking']

/**
 * Chip for "where this learner is": { variant, labelKey }. `journey` is from GET /api/learners.
 * A step that waits for somebody else says who, so "Needs your check" always means the reader.
 */
export function journeyChip(journey) {
  const { current, state, next_action: action } = journey
  if (!current) return { variant: 'done', labelKey: 'learners.status.upToDate' }
  if (state === 'needs_check') {
    if (action) return { variant: 'check', labelKey: 'status.check' }
    return { variant: 'not_started', labelKey: current === 'tracking' ? 'learners.status.waitTeacher' : 'learners.status.waitCoordinator' }
  }
  if (state === 'in_progress') {
    return current === 'report' ? { variant: 'reading', labelKey: 'status.reading' } : { variant: 'possible', labelKey: 'tracker.state.in_progress' }
  }
  return { variant: 'not_started', labelKey: 'status.not_started' }
}

/** The School Head only reads, so nothing on the list is theirs to do. */
export const hasNextSteps = (role) => role !== ROLES.SCHOOL_HEAD
