const same = (a, b) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase()
const fits = (goal, skill) => same(goal.domain, skill.domain) && same(goal.skill_name, skill.skill)

/** The skills a template keeps: the area and skill of each ticked goal. */
export const skillsOf = (goals) => goals.filter((g) => g.domain || g.skill_name).map((g) => ({ domain: g.domain ?? null, skill: g.skill_name ?? null }))

/** This learner's IEP goals with a skill of the template, and how many of its skills this IEP doesn't have. */
export function matchTemplate(template, goals) {
  return {
    goalIds: goals.filter((g) => template.skills.some((s) => fits(g, s))).map((g) => g.id),
    skipped: template.skills.filter((s) => !goals.some((g) => fits(g, s))).length,
  }
}
