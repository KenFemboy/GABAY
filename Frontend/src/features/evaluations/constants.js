import { ROLES } from '../../auth/roles'

export const EVALUATION_WRITER_ROLES = [ROLES.SNED_COORDINATOR, ROLES.TEACHER]
export const EVALUATION_FINALIZER_ROLES = [ROLES.SNED_COORDINATOR]

export const RATINGS = [
  { value: 'met', label: 'Goal met' },
  { value: 'progressing', label: 'Progressing' },
  { value: 'limited_progress', label: 'Limited progress' },
  { value: 'insufficient_evidence', label: 'Not enough evidence' },
]
export const RATING_LABELS = Object.fromEntries(RATINGS.map((r) => [r.value, r.label]))
