import { METHOD_RULES } from '../progress/constants'

/**
 * How a goal is answered on the quick log, from its measurement method:
 *   count  – "7 of 10" (percent and checklist goals save correct/total, trials save value/out_of)
 *   tally  – a count without a total
 *   rating – buttons 1 to 4, for rubric goals whose target is 4 or less
 *   number – anything else (minutes, per minute, longer rubrics)
 */
export function measureKind(goal) {
  const method = goal.measurement_method
  if (method === 'frequency') return 'tally'
  if (method === 'rubric' && goal.target_value != null && goal.target_value <= 4) return 'rating'
  const rule = METHOD_RULES[method]
  return rule?.allowCorrectTotal || rule?.needsOutOf ? 'count' : 'number'
}

/** A fresh answer. The total is a visible, editable starting point; the result itself starts empty. */
export function emptyMeasure(goal) {
  const trials = goal.measurement_method === 'trials'
  const total = trials && goal.target_value != null && goal.target_value <= 5 ? '5' : '10'
  return { percent: false, count: '', total, value: '' }
}

const isCount = (goal, m) => measureKind(goal) === 'count' && !m.percent

/** null when fine, else { field, key, vars } (key = string to show). The server checks again. */
export function checkMeasure(goal, m) {
  const rule = METHOD_RULES[goal.measurement_method]
  if (isCount(goal, m)) {
    const count = Number(m.count), total = Number(m.total)
    const max = rule.needsOutOf ? 50 : 10000
    if (m.count === '') return { field: 'count', key: 'quicklog.err.empty' }
    if (m.total === '' || total <= 0 || total > max) return { field: 'total', key: 'quicklog.err.total', vars: { max } }
    if (count < 0 || count > total) return { field: 'count', key: 'quicklog.err.over', vars: { total } }
    return null
  }
  const raw = measureKind(goal) === 'tally' ? m.count : m.value
  const field = measureKind(goal) === 'tally' ? 'count' : 'value'
  const value = Number(raw)
  if (raw === '') return { field, key: 'quicklog.err.empty' }
  if (!rule) return null
  if (value > rule.max || value < rule.min || (rule.exclusiveMin && value === rule.min)) {
    return { field, key: rule.exclusiveMin ? 'quicklog.err.rangeAbove' : 'quicklog.err.range', vars: { min: rule.min, max: rule.max } }
  }
  if (rule.integer && !Number.isInteger(value)) return { field, key: 'quicklog.err.whole' }
  return null
}

/** The value fields of POST /progress. */
export function measurePayload(goal, m) {
  if (isCount(goal, m)) {
    return METHOD_RULES[goal.measurement_method].needsOutOf
      ? { value: Number(m.count), out_of: Number(m.total) }
      : { correct: Number(m.count), total: Number(m.total) }
  }
  return { value: Number(measureKind(goal) === 'tally' ? m.count : m.value) }
}
