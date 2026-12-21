import { CircleCheck, Eye, KeyRound, Pencil, Settings, Sparkles, UserCog } from 'lucide-react'

import { ROLE_LABELS, ROLES } from '../../auth/roles'

/** Who may open the audit log (backend: app/routers/audit.py require_audit_viewers). */
export const AUDIT_ROLES = [ROLES.SYSTEM_ADMIN, ROLES.SNED_COORDINATOR]

/** Icon + word per entry type. The same neutral look for all: amber and red stay for things to act on. */
const CATEGORY_ICON = {
  auth: KeyRound, admin: UserCog, settings: Settings, access: Eye, change: Pencil, approval: CircleCheck, ai: Sparkles,
}

/** { Icon, label } for an audit row's chip. School years are settings, not accounts. */
export function categoryOf(row, t) {
  const kind = row.category === 'admin' && row.entity_type === 'school_year' ? 'settings' : row.category
  return { Icon: CATEGORY_ICON[kind] ?? Pencil, label: CATEGORY_ICON[kind] ? t(`audit.category.${kind}`) : kind }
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
  school_year: 'School year',
}

/** Never shown: match scores and the settings behind them (staff see "Strong match" / "Possible match"). */
const HIDDEN_DETAILS = new Set(['score', 'min_score', 'threshold', 'top_k', 'rank'])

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
  return Object.entries(details ?? {})
    .filter(([key]) => !HIDDEN_DETAILS.has(key))
    .map(([key, value]) => ({ key, label: humanize(key), value: formatValue(value) }))
}

/**
 * The entry as a plain sentence: [{ text, strong }]. The people it names are strong.
 * Wording lives in "audit.say.<action>"; an action without wording falls back to "who: summary".
 * `accounts` is a Map of user id -> name, for entries about a staff account.
 */
export function sentenceParts(row, t, accounts = new Map()) {
  const base = `audit.say.${row.action}`
  const keys = [base]
  if (row.details?.automatic) keys.unshift(`${base}.auto`)
  if (row.details?.status?.to === 'graduated') keys.unshift(`${base}.graduated`)
  const key = keys.find((k) => t(k) !== k) ?? 'audit.other'
  const who = row.actor_name && row.actor_name !== 'anonymous' ? row.actor_name : t('audit.someone')
  const names = {
    who,
    // The Administrator gets no learner names: "a learner (ID 142)".
    learner: row.learner_name ?? row.learner_code ?? (row.learner_id != null ? t('audit.aLearnerWithId', { id: row.learner_id }) : t('audit.aLearner')),
    account: accounts.get(row.entity_id) ?? t('audit.anAccount'),
    email: row.details?.email ?? t('audit.unknownEmail'),
    summary: row.summary,
  }
  return t(key).split(/(\{\w+\})/).filter(Boolean).map((part) => {
    const name = part.match(/^\{(\w+)\}$/)?.[1]
    return name in names ? { text: names[name], strong: name !== 'summary' } : { text: part, strong: false }
  })
}

const CHANGES = ['status', 'role', 'grade_level', 'school_year']
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1)

/** What an entry stores as "before" and "after": [{ key, before, after }]. The log never keeps record text. */
export function changesOf(row, t) {
  const details = row.details ?? {}
  const pairs = CHANGES.filter((key) => details[key]?.from !== undefined && details[key]?.to !== undefined)
    .map((key) => [key, details[key]])
  if (row.action === 'school_year.rollover' && details.from && details.to) pairs.push(['school_year', details])
  return pairs.map(([key, { from, to }]) => {
    const say = (value) => t(`audit.change.${key}`, { value: key === 'role' ? ROLE_LABELS[value] ?? value : capital(formatValue(value)) })
    return { key, before: say(from), after: say(to) }
  })
}

/** Names of the changed fields, when the entry only stores which fields changed. */
export const changedFields = (row) => (Array.isArray(row.details?.fields) ? row.details.fields.map(humanize) : [])

// The same rule as home_service.UNUSUAL_FAILURES / UNUSUAL_MINUTES on the server.
const UNUSUAL_FAILURES = 5
const UNUSUAL_MS = 15 * 60 * 1000

/** Ids of entries to mark "Unusual": 5 or more failed sign-ins on one account within 15 minutes, and lock-outs. */
export function unusualIds(items) {
  const ids = new Set()
  const byEmail = new Map()
  for (const row of items) {
    if (row.action === 'auth.login_throttled') ids.add(row.id)
    if (row.action !== 'auth.login_failed' || !row.details?.email) continue
    const list = byEmail.get(row.details.email) ?? []
    list.push({ id: row.id, at: new Date(row.occurred_at).getTime() })
    byEmail.set(row.details.email, list)
  }
  for (const list of byEmail.values()) {
    list.sort((a, b) => a.at - b.at)
    for (let i = 0; i + UNUSUAL_FAILURES <= list.length; i += 1) {
      const group = list.slice(i, i + UNUSUAL_FAILURES)
      if (group.at(-1).at - group[0].at <= UNUSUAL_MS) group.forEach((row) => ids.add(row.id))
    }
  }
  return ids
}

const dayKey = (date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`

/** Newest-first entries grouped by day: [{ key, heading, items }]. */
export function groupByDay(items, t, locale, now = new Date()) {
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  const groups = []
  for (const row of items) {
    const at = new Date(row.occurred_at)
    const key = dayKey(at)
    if (groups.at(-1)?.key !== key) {
      const date = at.toLocaleDateString(locale, {
        weekday: 'long', month: 'long', day: 'numeric', ...(at.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
      })
      const heading = key === dayKey(now) ? t('audit.today', { date }) : key === dayKey(yesterday) ? t('audit.yesterday', { date }) : date
      groups.push({ key, heading, items: [] })
    }
    groups.at(-1).items.push(row)
  }
  return groups
}

export const formatClock = (iso, locale) => new Date(iso).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })

const ADMIN_PAGES = ['/admin/users', '/admin/school-year']

/** Link to the record an audit row is about, when there is a page for it that `role` can open. */
export function recordLink(row, role) {
  const link = pageOf(row)
  if (!link || !role) return link
  return ADMIN_PAGES.includes(link) === (role === ROLES.SYSTEM_ADMIN) || link === '/admin/school-year' ? link : null
}

function pageOf(row) {
  const lid = row.learner_id
  switch (row.entity_type) {
    case 'learner': return `/learners/${row.entity_id}`
    case 'iep': return lid ? `/learners/${lid}/ieps/${row.entity_id}` : null
    case 'evaluation': return lid ? `/learners/${lid}/evaluations/${row.entity_id}` : null
    case 'assessment': return lid ? `/learners/${lid}/assessments/${row.entity_id}/check` : null
    case 'goal': return '/goals'
    case 'user': return '/admin/users'
    case 'school_year': return '/admin/school-year'
    default: return lid ? `/learners/${lid}` : null
  }
}

export const formatTime = (iso) => new Date(iso).toLocaleString()
