import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { getAnalyticsActivity, getAnalyticsDefinitions, getAnalyticsFilters, getAnalyticsOverview } from '../../api/analyticsApi'
import useAuth from '../../auth/useAuth'
import { ROLES } from '../../auth/roles'
import { HBarChart, LineChart, SegmentedBar, StackedHBar } from '../../shared/charts/AnalyticsCharts'
import Alert from '../../shared/components/Alert'
import { inputClass, secondaryButtonClass } from '../../shared/forms/styles'
import { getErrorMessage } from '../../shared/utils/apiError'
import { DOMAIN_LABELS } from '../assessments/constants'
import { GOAL_STATUS, GRADE_LABEL, STATUS_GROUPS } from './constants'
import useT from '../../shared/i18n/useT'

const isoDay = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)

function InfoTip({ def }) {
  if (!def) return null
  return (
    <span className="group relative ml-1 inline-block cursor-help align-middle text-xs text-slate-400" tabIndex={0}>
      ⓘ
      <span className="pointer-events-none absolute left-1/2 top-5 z-20 hidden w-64 -translate-x-1/2 rounded-md border border-slate-200 bg-white p-2 text-left text-xs font-normal text-slate-700 shadow-lg group-focus:block group-hover:block">
        <strong className="block text-slate-900">{def.label}</strong>{def.definition}
      </span>
    </span>
  )
}

export function StatTile({ label, value, sub, to, def }) {
  const body = (
    <div className="h-full rounded-xl border border-slate-200 bg-white p-4 transition hover:border-indigo-300">
      <div className="text-sm text-slate-600">{label}<InfoTip def={def} /></div>
      <div className="mt-1 text-3xl font-semibold text-slate-900">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
    </div>
  )
  return to ? <Link aria-label={`${label}: ${value}. Show the list`} className="block" to={to}>{body}</Link> : body
}

function Card({ title, def, children, empty }) {
  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="font-semibold text-slate-900">{title}<InfoTip def={def} /></h2>
      {empty || children}
    </section>
  )
}

function Empty({ children }) {
  return <div className="rounded-lg bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">{children}</div>
}

export default function AnalyticsPage() {
  const { t } = useT()
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const [options, setOptions] = useState(null)
  const [defs, setDefs] = useState({})
  const [overview, setOverview] = useState(null)
  const [activity, setActivity] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true
    Promise.all([getAnalyticsFilters(), getAnalyticsDefinitions()])
      .then(([o, d]) => { if (active) { setOptions(o.data); setDefs(d.data.metrics) } })
      .catch((err) => { if (active) setError(getErrorMessage(err)) })
    return () => { active = false }
  }, [])

  // Default school year: the current one if it has learners, otherwise the latest with data.
  const schoolYear = params.get('school_year')
    || (options && (options.school_years.includes(options.current_school_year) ? options.current_school_year : options.school_years[0]))
    || options?.current_school_year
  const filterParams = useMemo(() => {
    const p = { school_year: schoolYear }
    for (const k of ['grade', 'section']) if (params.get(k)) p[k] = params.get(k)
    return p
  }, [schoolYear, params])
  const rangeParams = useMemo(() => {
    const p = {}
    for (const k of ['from', 'to']) if (params.get(k)) p[k] = params.get(k)
    return p
  }, [params])

  useEffect(() => {
    if (!schoolYear) return undefined
    let active = true
    getAnalyticsOverview(filterParams)
      .then(({ data }) => { if (active) setOverview(data) })
      .catch((err) => { if (active) setError(getErrorMessage(err)) })
    return () => { active = false }
  }, [filterParams, schoolYear])

  useEffect(() => {
    if (!schoolYear) return undefined
    let active = true
    getAnalyticsActivity({ ...filterParams, ...rangeParams })
      .then(({ data }) => { if (active) setActivity(data) })
      .catch((err) => { if (active) setError(getErrorMessage(err)) })
    return () => { active = false }
  }, [filterParams, rangeParams, schoolYear])

  const setParam = (key, value) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key === 'school_year') { next.delete('from'); next.delete('to') }
    setParams(next)
  }
  const preset = (days) => {
    const next = new URLSearchParams(params)
    if (days) {
      const to = new Date()
      const from = new Date(to.getTime() - days * 86400000)
      next.set('from', isoDay(from))
      next.set('to', isoDay(to))
    } else { next.delete('from'); next.delete('to') }
    setParams(next)
  }

  const drill = (metric, value) => {
    const q = new URLSearchParams({ ...filterParams, metric })
    if (value) q.set('value', value)
    return `/analytics/drilldown?${q.toString()}`
  }

  if (error) return <Alert>{error}</Alert>
  if (!options || !overview) return <p className="text-slate-500">Loading analytics…</p>

  const c = overview.caseload
  const g = overview.goals
  const noLearners = c.active_learners === 0
  const isTeacher = user.role === ROLES.TEACHER

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">{t('nav.analytics')}</h1>
        <p className="text-sm text-slate-600">
          {isTeacher ? 'Your assigned learners' : 'All learners'} · active learners in {filterParams.school_year}
          {filterParams.grade && ` · ${GRADE_LABEL(filterParams.grade)}`}{filterParams.section && ` · ${filterParams.section}`}.
          {' '}<a className="text-indigo-600 hover:underline" href="#definitions">How are these counted?</a>
        </p>
      </div>

      {/* One filter row scopes everything below. */}
      <div className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
        <label className="text-xs text-slate-600">School year
          <select className={`${inputClass} mt-0 py-1 text-sm`} onChange={(e) => setParam('school_year', e.target.value)} value={schoolYear}>
            {[...new Set([options.current_school_year, ...options.school_years])].map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-600">Grade
          <select className={`${inputClass} mt-0 py-1 text-sm`} onChange={(e) => setParam('grade', e.target.value)} value={params.get('grade') ?? ''}>
            <option value="">All grades</option>
            {options.grades.map((gr) => <option key={gr} value={gr}>{GRADE_LABEL(gr)}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-600">Section
          <select className={`${inputClass} mt-0 py-1 text-sm`} onChange={(e) => setParam('section', e.target.value)} value={params.get('section') ?? ''}>
            <option value="">All sections</option>
            {options.sections.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <span className="mx-1 hidden h-8 border-l border-slate-300 sm:block" />
        <div className="text-xs text-slate-600">
          Activity period
          <div className="mt-0.5 flex flex-wrap gap-1">
            {[['School year', null], ['Last 30 days', 30], ['Last 90 days', 90]].map(([label, days]) => {
              const on = days ? params.get('from') && Math.round((new Date(params.get('to')) - new Date(params.get('from'))) / 86400000) === days : !params.get('from')
              return <button className={`${secondaryButtonClass} px-2 py-1 text-xs ${on ? 'ring-2 ring-indigo-400' : ''}`} key={label} onClick={() => preset(days)} type="button">{label}</button>
            })}
            <input aria-label="From" className={`${inputClass} mt-0! w-36! py-1 text-xs`} onChange={(e) => setParam('from', e.target.value)} type="date" value={params.get('from') ?? ''} />
            <input aria-label="To" className={`${inputClass} mt-0! w-36! py-1 text-xs`} onChange={(e) => setParam('to', e.target.value)} type="date" value={params.get('to') ?? ''} />
          </div>
        </div>
      </div>

      {noLearners ? (
        <Empty>
          {isTeacher
            ? <>No active learners are assigned to you for {filterParams.school_year}. Ask the SNED Coordinator to assign learners.</>
            : <>No active learners match these filters. <Link className="text-indigo-600 hover:underline" to="/learners">Go to Learners</Link> or change the filters.</>}
        </Empty>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <StatTile def={defs.active_learners} label="Active learners" to={drill('active_learners')} value={c.active_learners} />
            <StatTile def={defs.iep_coverage_pct} label="IEP coverage" sub={`${c.iep_finalized} of ${c.active_learners} with a finalized IEP`} to={drill('iep_finalized')} value={c.iep_coverage_pct == null ? '—' : `${c.iep_coverage_pct}%`} />
            <StatTile def={defs.goals_total} label="Goals tracked" sub={g.on_track_or_met_pct == null ? 'No goals with data yet' : `${g.on_track_or_met_pct}% on track or met`} to={drill('goals_total')} value={g.goals_total} />
            <StatTile def={defs.goals_below_aim} label="Goals below aim" to={drill('goal_status', 'below_aim')} value={g.goals_below_aim} />
            <StatTile def={defs.reviews_due_30d} label="Reviews due (30 days)" to={drill('reviews_due_30d')} value={c.reviews_due_30d} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card def={defs.iep_coverage_pct} title="IEP coverage">
              <SegmentedBar
                parts={[
                  { key: 'final', label: 'Finalized IEP', value: c.iep_finalized, color: '#257de0', to: drill('iep_finalized') },
                  { key: 'draft', label: 'Draft only', value: c.iep_draft_only, color: '#84b9f3', to: drill('iep_draft_only') },
                  { key: 'none', label: 'No IEP', value: c.iep_none, color: '#c2c2c2', to: drill('iep_none') },
                ]}
                totalLabel="IEP coverage"
              />
            </Card>
            <Card def={defs.learners_by_grade} title="Learners by grade">
              <HBarChart rows={c.learners_by_grade.map((r) => ({ key: r.grade, label: GRADE_LABEL(r.grade), value: r.count, color: '#257de0', to: drill('grade', r.grade) }))} />
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card
              def={defs.goals_by_status}
              empty={g.goals_total === 0 && <Empty>No goals to track yet. Finalize a learner's IEP to start tracking goals (learner profile → IEP tab).</Empty>}
              title="Goals by status"
            >
              <HBarChart rows={Object.entries(GOAL_STATUS).map(([k, s]) => ({ key: k, label: s.label, icon: s.icon, value: g.goals_by_status[k] ?? 0, color: s.color, to: drill('goal_status', k) }))} />
            </Card>
            <Card
              def={defs.goals_by_domain_status}
              empty={g.goals_total === 0 && <Empty>Goals appear here by domain once an IEP is finalized.</Empty>}
              title="Goals by domain"
            >
              <StackedHBar
                groups={STATUS_GROUPS}
                linkFor={(domain, group) => drill('domain', group ? `${domain}:${STATUS_GROUPS.find((x) => x.key === group).statuses.join(',')}` : domain)}
                rows={g.goals_by_domain_status.map((d) => ({
                  key: d.domain,
                  label: DOMAIN_LABELS[d.domain] ?? d.domain,
                  segments: STATUS_GROUPS.map((grp) => ({ key: grp.key, value: grp.statuses.reduce((s, st) => s + (d.statuses[st] ?? 0), 0) })),
                }))}
              />
            </Card>
          </div>

          <Card
            def={defs.ilaw_per_month}
            empty={activity && activity.ilaw_total + activity.progress_total === 0 && (
              <Empty>No ILAW activities or progress records between {activity.date_from} and {activity.date_to}. Try a wider period or another school year.</Empty>
            )}
            title="Activity per month"
          >
            {activity && (
              <div className="grid gap-4 lg:grid-cols-[1fr_12rem]">
                <LineChart
                  labels={activity.months}
                  series={[
                    { key: 'ilaw', label: 'ILAW activities', values: activity.ilaw_per_month },
                    { key: 'progress', label: 'Progress records', values: activity.progress_per_month },
                  ]}
                />
                <div className="space-y-3">
                  {/* The tile is h-full; this wrapper keeps it at its own height, so the dates stay inside the card. */}
                  <div>
                    <StatTile def={defs.ilaw_linked_pct} label="ILAW linked to a goal" sub={`${activity.ilaw_linked} of ${activity.ilaw_total} activities`} value={activity.ilaw_linked_pct == null ? '—' : `${activity.ilaw_linked_pct}%`} />
                  </div>
                  <p className="text-xs text-slate-500">{activity.date_from} to {activity.date_to}</p>
                </div>
              </div>
            )}
          </Card>
        </>
      )}

      <details className="rounded-lg border border-slate-200 bg-white p-4 text-sm" id="definitions">
        <summary className="cursor-pointer font-semibold text-slate-900">Metric definitions</summary>
        <dl className="mt-3 grid gap-3 md:grid-cols-2">
          {Object.entries(defs).map(([k, d]) => (
            <div key={k}><dt className="font-medium text-slate-800">{d.label}</dt><dd className="text-slate-600">{d.definition}</dd></div>
          ))}
        </dl>
      </details>
    </div>
  )
}
