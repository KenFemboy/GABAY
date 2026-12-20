import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { getAnalyticsFilters, getAnalyticsOverview } from '../../api/analyticsApi'
import { StatTile } from '../analytics/AnalyticsPage'

/** Four compact analytics tiles on the dashboard; each opens the Analytics page. */
export default function DashboardSummary() {
  const [data, setData] = useState(null)
  const [year, setYear] = useState(null)

  useEffect(() => {
    let active = true
    getAnalyticsFilters()
      .then(({ data: o }) => {
        const y = o.school_years.includes(o.current_school_year) ? o.current_school_year : (o.school_years[0] ?? o.current_school_year)
        if (active) setYear(y)
        return getAnalyticsOverview({ school_year: y })
      })
      .then(({ data: d }) => { if (active) setData(d) })
      .catch(() => {})
    return () => { active = false }
  }, [])

  if (!data) return null
  const c = data.caseload
  const g = data.goals
  const to = `/analytics?school_year=${year}`
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-ink">At a glance · {year}</h2>
        <Link className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline" to={to}>Open Analytics</Link>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Active learners" to={to} value={c.active_learners} />
        <StatTile label="IEP coverage" to={to} value={c.iep_coverage_pct == null ? '—' : `${c.iep_coverage_pct}%`} />
        <StatTile label="Goals tracked" to={to} value={g.goals_total} />
        <StatTile label="Goals falling behind" to={to} value={g.goals_below_aim} />
      </div>
    </section>
  )
}
