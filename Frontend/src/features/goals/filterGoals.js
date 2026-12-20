export const STATUSES = ['active', 'draft', 'archived']

/** The same rules as goal_service.list_goals on the server, for a goal bank that is already loaded. */
function matches(goal, filters, skip) {
  const v = goal.current_version
  const q = filters.q.trim().toLowerCase()
  return (skip === 'status' || goal.status === filters.status)
    && (skip === 'domain' || !filters.domain || v.domain.id === filters.domain)
    && (!filters.skill || String(v.skill.id) === filters.skill)
    && (!filters.grade_band || v.grade_band === filters.grade_band || v.grade_band === 'any')
    && (!filters.method || v.measurement_method === filters.method)
    && (!q || [v.statement, goal.code, v.criterion ?? ''].some((text) => text.toLowerCase().includes(q)))
}

const tally = (goals, keyOf) => goals.reduce((map, goal) => map.set(keyOf(goal), (map.get(keyOf(goal)) ?? 0) + 1), new Map())

/**
 * { goals, areas, statuses }: the goals to show, and how many each area pill and each status tab
 * would show. Every count follows the other filters, so a number is always what a click gives.
 */
export function filterGoals(all, filters) {
  return {
    goals: all.filter((g) => matches(g, filters)),
    areas: tally(all.filter((g) => matches(g, { ...filters, skill: '' }, 'domain')), (g) => g.current_version.domain.id),
    statuses: tally(all.filter((g) => matches(g, filters, 'status')), (g) => g.status),
  }
}
