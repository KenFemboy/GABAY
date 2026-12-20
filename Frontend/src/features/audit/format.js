import { ROLES } from '../../auth/roles'

/** Who may open the audit log (backend: app/routers/audit.py require_audit_viewers). */
export const AUDIT_ROLES = [ROLES.SYSTEM_ADMIN, ROLES.SNED_COORDINATOR]

export const CATEGORY = {
  auth: { label: 'Sign-in', className: 'bg-line-soft text-body2' },
  admin: { label: 'Accounts', className: 'bg-line-soft text-body2' },
  access: { label: 'Viewed', className: 'bg-info-tint text-info' },
  change: { label: 'Changed', className: 'bg-primary-wash text-primary-dark' },
  approval: { label: 'Approval', className: 'bg-primary-tint text-primary-dark' },
  ai: { label: 'AI / model', className: 'bg-amber-wash text-amber-text' },
}

export const ENTITY_LABEL = {
  learner: 'Learner',
  assessment: 'Assessment',
  extraction: 'Extraction',
  iep: 'IEP',
  evaluation: 'Evaluation',
  goal: 'Goal',
  goal_domain: 'Goal domain',
  goal_skill: 'Goal skill',
  ilaw_entry: 'ILAW entry',
  progress_record: 'Progress record',
  recommendation: 'Goal suggestion',
  matching_run: 'Matching run',
  user: 'User account',
}

const humanize = (key) => key.replace(/_/g, ' ')

function formatValue(value) {
  if (value === null || value === undefined || value === '') return '—'
  if (Array.isArray(value)) return value.length ? value.map(formatValue).join(', ') : 'none'
  if (typeof value === 'object') {
    if ('from' in value && 'to' in value) return `${formatValue(value.from)} → ${formatValue(value.to)}`
    return Object.entries(value).map(([k, v]) => `${humanize(k)}: ${formatValue(v)}`).join('; ')
  }
  if (typeof value === 'boolean') return value ? 'yes' : 'no'
  if (typeof value === 'number' && !Number.isInteger(value)) return value.toFixed(3)
  return String(value).replace(/_/g, ' ')
}

/** The sanitized details object as short "label: value" lines. */
export function describeDetails(details) {
  return Object.entries(details ?? {}).map(([key, value]) => ({ key, label: humanize(key), value: formatValue(value) }))
}

/** Link to the record an audit row is about, when there is a page for it. */
export function recordLink(row) {
  const lid = row.learner_id
  switch (row.entity_type) {
    case 'learner': return `/learners/${row.entity_id}`
    case 'iep': return lid ? `/learners/${lid}/ieps/${row.entity_id}` : null
    case 'evaluation': return lid ? `/learners/${lid}/evaluations/${row.entity_id}` : null
    case 'assessment': return lid ? `/learners/${lid}/assessments/${row.entity_id}/check` : null
    case 'goal': return '/goals'
    case 'user': return '/admin/users'
    default: return lid ? `/learners/${lid}` : null
  }
}

export const formatTime = (iso) => new Date(iso).toLocaleString()
