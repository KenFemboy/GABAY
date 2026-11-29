import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { getAnalyticsDrilldown } from '../../api/analyticsApi'
import Alert from '../../shared/components/Alert'
import { getErrorMessage } from '../../shared/utils/apiError'
import { DOMAIN_LABELS } from '../assessments/constants'
import { GOAL_STATUS, GRADE_LABEL, STATUS_GROUPS } from './constants'

const TITLES = {
  active_learners: () => 'Active learners',
  grade: (v) => `Learners in ${GRADE_LABEL(v)}`,
  iep_finalized: () => 'Learners with a finalized IEP',
  iep_draft_only: () => 'Learners with a draft IEP only',
  iep_none: () => 'Learners without an IEP',
  reviews_due_30d: () => 'Annual reviews due in the next 30 days',
  goals_total: () => 'All tracked goals',
  goal_status: (v) => `Goals: ${GOAL_STATUS[v]?.label ?? v}`,
  domain: (v) => {
    const [d, statuses] = v.split(':')
    const group = statuses && STATUS_GROUPS.find((g) => g.statuses.join(',') === statuses)
    return `Goals in ${DOMAIN_LABELS[d] ?? d}${statuses ? ` · ${group?.label ?? GOAL_STATUS[statuses]?.label ?? statuses}` : ''}`
  },
}
const UNIT = { percent: '%', trials: ' trials', count: '', minutes: ' min', wpm: ' wpm', level: '' }

/** The rows behind a number on the Analytics page. */
export default function DrilldownPage() {
  const [params] = useSearchParams()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const metric = params.get('metric')
  const value = params.get('value')

  useEffect(() => {
    let active = true
    getAnalyticsDrilldown(Object.fromEntries(params))
      .then(({ data: d }) => { if (active) setData(d) })
      .catch((err) => { if (active) setError(getErrorMessage(err)) })
    return () => { active = false }
  }, [params])

  const back = new URLSearchParams(params)
  back.delete('metric')
  back.delete('value')
  const title = (TITLES[metric] ?? (() => metric))(value ?? '')

  return (
    <div className="space-y-4">
      <div>
        <Link className="text-sm text-indigo-600 hover:underline" to={`/analytics?${back.toString()}`}>← Back to Analytics</Link>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">{title}</h1>
        <p className="text-sm text-slate-600">
          {params.get('school_year')}{params.get('grade') && ` · ${GRADE_LABEL(params.get('grade'))}`}{params.get('section') && ` · ${params.get('section')}`}
          {data && ` · ${data.total} ${data.kind === 'goals' ? 'goal' : 'learner'}${data.total === 1 ? '' : 's'}`}
        </p>
      </div>
      {error && <Alert>{error}</Alert>}
      {!data && !error && <p className="text-slate-500">Loading…</p>}
      {data && data.total === 0 && <p className="rounded-lg bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">Nothing to list for this number.</p>}
      {data?.kind === 'learners' && data.total > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600"><tr><th className="px-3 py-2">Learner</th><th className="px-3 py-2">Code</th><th className="px-3 py-2">Grade</th><th className="px-3 py-2">Section</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.learners.map((l) => (
                <tr key={l.id}>
                  <td className="px-3 py-2"><Link className="font-medium text-indigo-700 hover:underline" to={`/learners/${l.id}?tab=iep`}>{l.full_name}</Link></td>
                  <td className="px-3 py-2 text-slate-600">{l.learner_code}</td>
                  <td className="px-3 py-2">{GRADE_LABEL(l.grade_level)}</td>
                  <td className="px-3 py-2">{l.section}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data?.kind === 'goals' && data.total > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600"><tr><th className="px-3 py-2">Learner</th><th className="px-3 py-2">Goal</th><th className="px-3 py-2">Status</th><th className="px-3 py-2 text-right">Latest</th><th className="px-3 py-2 text-right">Target</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.goals.map((r) => (
                <tr key={r.goal_id}>
                  <td className="px-3 py-2"><Link className="font-medium text-indigo-700 hover:underline" to={`/learners/${r.learner_id}?tab=progress`}>{r.learner_name}</Link><div className="text-xs text-slate-500">{r.learner_code}</div></td>
                  <td className="max-w-md px-3 py-2"><span className="font-medium">Goal {r.goal_number}</span>{r.domain && <span className="text-xs text-slate-500"> · {DOMAIN_LABELS[r.domain] ?? r.domain}</span>}<div className="text-slate-700">{r.statement.slice(0, 120)}{r.statement.length > 120 ? '…' : ''}</div></td>
                  <td className="px-3 py-2 text-xs"><span aria-hidden="true">{GOAL_STATUS[r.status]?.icon}</span> {GOAL_STATUS[r.status]?.label ?? r.status}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.latest == null ? '—' : `${r.latest}${UNIT[r.unit] ?? ''}`}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.target == null ? '—' : `${r.target}${UNIT[r.unit] ?? ''}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
