/** The four parts of a new goal, in sentence order. */
export const PARTS = ['condition', 'behavior', 'criterion', 'timeframe']

const tidy = (text) => text.trim().replace(/\s+/g, ' ').replace(/[\s.,;:]+$/, '')
/** "the learner will" is already in the sentence, so typing it again must not repeat it. */
const withoutLead = (text) => tidy(text).replace(/^(the learner|the student|the child|he|she|they)\s+will(\s+|$)/i, '')
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1)

/**
 * The goal as pieces of one sentence: [{ text, missing }]. A part that is still empty shows its
 * `names[part]` as a placeholder, so people see what the sentence needs.
 */
export function goalPieces(parts, names) {
  const value = { ...Object.fromEntries(PARTS.map((p) => [p, tidy(parts[p] ?? '')])), behavior: withoutLead(parts.behavior ?? '') }
  const piece = (part) => (value[part] ? { text: part === 'condition' ? capital(value[part]) : value[part], missing: false } : { text: `[${names[part]}]`, missing: true })
  const plain = (text) => ({ text, missing: false })
  return [piece('condition'), plain(', the learner will '), piece('behavior'), plain(', '), piece('criterion'), plain(', '), piece('timeframe'), plain('.')]
}

/** Parts that still need words. */
export const missingParts = (parts) => PARTS.filter((p) => !(p === 'behavior' ? withoutLead(parts[p] ?? '') : tidy(parts[p] ?? '')))

/** The finished sentence, saved as the goal's statement. */
export const composeGoal = (parts) => goalPieces(parts, {}).map((p) => p.text).join('')
