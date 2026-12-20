import { formatMeasure } from '../progress/constants'

/**
 * What a year-end evaluation says about its evidence. The stored snapshot is de-identified: it has
 * week numbers, not dates. `records` (id -> progress record) adds the dates back for staff.
 */

const find = (snapshot, key, id) => (snapshot?.[key] ?? []).find((x) => x.id === id)
const isGoalRef = (id) => /^G\d+$/.test(id)
/** "P12", "O12" and "R12" are progress record 12 (see evaluation_evidence.build_package). */
const recordOf = (records, id) => (/^[POR]\d+$/.test(id) ? records.get(Number(id.slice(1))) : undefined)

/** Snapshot rows follow the order of the IEP goals, like the goals of the evaluation. */
export const goalFacts = (snapshot, index) => snapshot?.goals?.[index] ?? null

const recordsOfGoal = (snapshot, ref) => ['progress', 'observations'].flatMap((key) => (snapshot?.[key] ?? []).filter((r) => r.goal === ref).map((r) => r.id))

/** True when nothing at all was logged for the goal this year. */
export function nothingLogged(snapshot, index) {
  const facts = goalFacts(snapshot, index)
  return Boolean(facts) && facts.data_points === 0 && recordsOfGoal(snapshot, facts.id).length === 0
}

/** The records behind a goal: the ones cited, or all of the goal's records when only the goal itself is. */
export function goalEvidence(snapshot, index, cited = []) {
  const records = cited.filter((id) => !isGoalRef(id))
  if (records.length > 0) return records
  const facts = goalFacts(snapshot, index)
  return facts ? recordsOfGoal(snapshot, facts.id) : []
}

/** { label, full } for one evidence id: a short chip (date and value), and everything the record says. */
export function describeChip(snapshot, records, id, t, locale) {
  const record = recordOf(records, id)
  const day = (week) => (record
    ? new Date(`${record.recorded_on}T00:00:00`).toLocaleDateString(locale, { month: 'short', day: 'numeric' })
    : t('eval.week', { week: week ?? '?' }))
  const value = (row) => (row.value == null ? '' : row.out_of ? t('progress.of', { value: row.value, total: row.out_of }) : formatMeasure(row.value, row.unit))
  const join = (...bits) => bits.filter(Boolean).join(' · ')

  const p = find(snapshot, 'progress', id)
  if (p) return { label: join(day(p.week), value(p)), full: join(day(p.week), t(`eval.kind.${p.type}`), value(p), p.note) }
  const o = find(snapshot, 'observations', id)
  if (o) return { label: join(day(o.week), value(o) || t('eval.kind.observation')), full: join(day(o.week), t('eval.kind.observation'), value(o), o.note) }
  const a = find(snapshot, 'activities', id)
  if (a) return { label: join(day(a.week), t('eval.kind.log')), full: join(day(a.week), t('eval.kind.log'), a.title, a.summary) }
  const r = find(snapshot, 'grades', id)
  if (r) return { label: join(`${r.subject} ${r.period}`, String(r.value)), full: join(t('eval.kind.grade'), `${r.subject} ${r.period}`, String(r.value)) }
  const f = find(snapshot, 'findings', id)
  if (f) return { label: t('eval.kind.finding'), full: join(t('eval.kind.finding'), f.text) }
  const g = find(snapshot, 'goals', id)
  if (g) return { label: t('eval.goalNumber', { number: id.slice(1) }), full: join(t('eval.goalNumber', { number: id.slice(1) }), g.statement) }
  return { label: id, full: id }
}

// The server starts each narrative with the numbers and this marker (evaluation_service.manual_content).
const MARKER = '[Describe'
const UNTOUCHED_EMPTY = /^No progress data was recorded for this goal\..*\[Describe[^\]]*\]$/

/** The narrative as the box shows it: empty when GABAY had nothing to write about the goal. */
export const startingNarrative = (narrative, snapshot, index) => (
  nothingLogged(snapshot, index) && UNTOUCHED_EMPTY.test((narrative ?? '').trim()) ? '' : narrative ?? '')

// The same rules as evaluation_service.finalize on the server.
const MIN_LENGTH = 20
const written = (text) => (text ?? '').trim().length >= MIN_LENGTH && !text.includes(MARKER)

/** What is left before the evaluation can be finalized: { summary: bool, done: [index], open: [index], left }. */
export function checklist(content) {
  const summary = (content.summary ?? '').trim().length >= MIN_LENGTH
  const done = []
  const open = []
  content.goals.forEach((g, i) => (written(g.narrative) ? done : open).push(i))
  return { summary, done, open, left: open.length + (summary ? 0 : 1) }
}
