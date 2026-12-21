import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { Info } from 'lucide-react'

import { activateGoal, createGoal, getIndexStatus, getTaxonomy, listGoals, reindexGoals, searchGoals } from '../../api/goalsApi'
import { getAppSettings } from '../../api/settingsApi'
import useAuth from '../../auth/useAuth'
import Alert from '../../shared/components/Alert'
import { cardClass, inputClass, primaryButtonClass, quietButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import useT from '../../shared/i18n/useT'
import { getErrorMessage } from '../../shared/utils/apiError'
import { GOAL_MANAGER_ROLES, GOAL_STATUSES as STATUSES, GRADE_BANDS, MEASUREMENT_METHODS } from './constants'
import GoalCard from './GoalCard'
import GoalDetail from './GoalDetail'
import GoalForm from './GoalForm'
import TaxonomyPanel from './TaxonomyPanel'

const PAGE_SIZE = 50
const EMPTY_FILTERS = { q: '', status: 'active', domain: null, skill: '', grade_band: '', method: '' }
const NO_SEARCH = { query: '', results: null, busy: false, error: null }

/** GET /goals parameters for these filters. The server filters, pages and counts; other readers only get active goals. */
function goalParams(filters, q, canManage) {
  const params = { q, domain: filters.domain, skill: filters.skill, grade_band: filters.grade_band, method: filters.method, status: canManage ? filters.status : null }
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== null && v !== ''))
}

const pillClass = (selected) => `inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold ${selected ? 'border-primary bg-primary text-white' : 'border-line-strong bg-surface text-ink hover:bg-ground'}`

export default function GoalBankPage() {
  const { user } = useAuth()
  const { t } = useT()
  const canManage = GOAL_MANAGER_ROLES.includes(user.role)
  const location = useLocation()
  const navigate = useNavigate()
  const imported = location.state?.imported ?? null // from GoalImportPage

  const [view, setView] = useState('goals') // goals | taxonomy
  const [taxonomy, setTaxonomy] = useState([])
  const [taxonomyKey, setTaxonomyKey] = useState(0)
  const [bank, setBank] = useState(null) // { items, total, counts } for the current filters
  const [loadError, setLoadError] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [filters, setFilters] = useState(imported ? { ...EMPTY_FILTERS, status: 'draft' } : EMPTY_FILTERS)
  const [search, setSearch] = useState('') // filters.q once the typing stops
  const [moreBusy, setMoreBusy] = useState(false)
  const loadCount = useRef(PAGE_SIZE) // how many the next load asks for: 50 after a filter change, as many as shown after a change to a goal
  const latest = useRef(0) // the newest load; older answers are dropped
  const [moreOpen, setMoreOpen] = useState(false)
  const [opened, setOpened] = useState(null) // null | { id, edit }
  const [writing, setWriting] = useState(false)
  const [message, setMessage] = useState(imported ? t('goals.import.done', { count: imported }) : null)
  const [indexStatus, setIndexStatus] = useState(null)
  const [indexBusy, setIndexBusy] = useState(false)
  const [indexError, setIndexError] = useState(null)
  const [similar, setSimilar] = useState(NO_SEARCH)
  const [secondCheck, setSecondCheck] = useState(null) // GOAL_REVIEW_SECOND_PERSON, for Coordinators
  const [activating, setActivating] = useState(null)
  const [actionError, setActionError] = useState(null)
  const writeButton = useRef(null)

  useEffect(() => {
    if (imported) navigate('.', { replace: true, state: null }) // not again after a reload
  }, [imported, navigate])

  useEffect(() => {
    let active = true
    getTaxonomy()
      .then(({ data }) => { if (active) setTaxonomy(data.domains) })
      .catch(() => {})
    return () => { active = false }
  }, [taxonomyKey])

  useEffect(() => {
    const timer = setTimeout(() => setSearch(filters.q.trim()), 300)
    return () => clearTimeout(timer)
  }, [filters.q])

  // Each value on its own, so typing in the search box waits for `search` instead of loading at every key.
  const { status, domain, skill, grade_band: gradeBand, method } = filters
  const params = useMemo(
    () => goalParams({ status, domain, skill, grade_band: gradeBand, method }, search, canManage),
    [status, domain, skill, gradeBand, method, search, canManage],
  )

  useEffect(() => {
    const request = ++latest.current
    listGoals({ ...params, counts: true, offset: 0, limit: Math.min(200, loadCount.current) })
      .then(({ data }) => { if (request === latest.current) { setBank(data); setLoadError(null) } })
      .catch((err) => { if (request === latest.current) setLoadError(getErrorMessage(err)) })
  }, [params, reloadKey])

  useEffect(() => {
    if (!canManage) return undefined
    let active = true
    getIndexStatus().then(({ data }) => { if (active) setIndexStatus(data) }).catch(() => {})
    return () => { active = false }
  }, [canManage, reloadKey])

  useEffect(() => {
    if (!canManage) return undefined
    let active = true
    getAppSettings().then(({ data }) => { if (active) setSecondCheck(data.goal_review_second_person) }).catch(() => {})
    return () => { active = false }
  }, [canManage])

  const refresh = useCallback(() => setReloadKey((k) => k + 1), [])
  const counts = bank?.counts ?? { areas: {}, statuses: {}, area_ids: [] }
  const areas = useMemo(() => taxonomy.filter((d) => counts.area_ids.includes(d.id)), [counts.area_ids, taxonomy])
  const inEveryArea = Object.values(counts.areas).reduce((sum, n) => sum + n, 0)
  const area = taxonomy.find((d) => d.id === filters.domain)
  const goals = bank?.items ?? []

  const filter = (changes) => { loadCount.current = PAGE_SIZE; setFilters((f) => ({ ...f, ...changes })) }
  const setField = (key) => (e) => filter({ [key]: e.target.value })

  const showMore = async () => {
    const request = latest.current
    setMoreBusy(true)
    try {
      const { data } = await listGoals({ ...params, offset: goals.length, limit: PAGE_SIZE })
      if (request !== latest.current) return // the filters changed meanwhile
      setBank((b) => {
        const have = new Set(b.items.map((g) => g.id))
        const items = [...b.items, ...data.items.filter((g) => !have.has(g.id))]
        loadCount.current = items.length
        return { ...b, items, total: data.total }
      })
    } catch (err) {
      setLoadError(getErrorMessage(err))
    } finally {
      setMoreBusy(false)
    }
  }

  const closeForm = () => { setWriting(false); writeButton.current?.focus() }

  const handleCreate = async (payload) => {
    const { data: goal } = await createGoal(payload)
    closeForm()
    setMessage(t('goals.sent', { code: goal.code }))
    setSimilar(NO_SEARCH)
    filter({ ...EMPTY_FILTERS, status: 'draft' })
    refresh()
  }

  const handleActivate = async (goal) => {
    setActivating(goal.id)
    setActionError(null)
    setMessage(null)
    try {
      await activateGoal(goal.id)
      setMessage(t('goals.activated', { code: goal.code }))
      refresh()
    } catch (err) {
      setActionError(getErrorMessage(err))
    } finally {
      setActivating(null)
    }
  }

  const handleReindex = async () => {
    setIndexBusy(true)
    setIndexError(null)
    try {
      const { data: r } = await reindexGoals()
      setIndexStatus(r.status)
      setMessage(t('goals.prepared', { count: r.status.indexed }))
    } catch (err) {
      setIndexError(getErrorMessage(err))
    } finally {
      setIndexBusy(false)
    }
  }

  const handleSimilar = async (e) => {
    e.preventDefault()
    setSimilar((s) => ({ ...s, busy: true, error: null }))
    try {
      const { data: r } = await searchGoals(similar.query.trim(), 10)
      setSimilar((s) => ({ ...s, busy: false, results: r.items }))
    } catch (err) {
      setSimilar((s) => ({ ...s, busy: false, error: getErrorMessage(err), results: null }))
    }
  }

  /** Arrow keys move between the status tabs, as screen reader users expect of tabs. */
  const onTabKey = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const next = STATUSES[(STATUSES.indexOf(filters.status) + step + STATUSES.length) % STATUSES.length]
    filter({ status: next })
    document.getElementById(`goals-tab-${next}`)?.focus()
  }

  const card = (goal, score) => (
    <GoalCard activating={activating === goal.id} canManage={canManage} goal={goal} key={goal.id} onActivate={handleActivate} onEdit={(id) => setOpened({ id, edit: true })} onOpen={(id) => setOpened({ id, edit: false })} score={score} />
  )

  const list = (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <input aria-label={t('goals.search')} className={`${inputClass} mt-0! min-w-0 flex-[1_1_14rem]`} onChange={setField('q')} placeholder={t('goals.searchHint')} type="search" value={filters.q} />
        <button aria-controls="goals-more" aria-expanded={moreOpen} className={quietButtonClass} onClick={() => setMoreOpen((o) => !o)} type="button">{t('goals.more')}</button>
      </div>
      {moreOpen && (
        <div className="grid gap-3 sm:grid-cols-3" id="goals-more">
          <select aria-label={t('goals.skill')} className={`${inputClass} mt-0!`} disabled={!area} onChange={setField('skill')} value={filters.skill}>
            <option value="">{t(area ? 'goals.allSkills' : 'goals.pickArea')}</option>
            {(area?.skills ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select aria-label={t('goals.gradeBand')} className={`${inputClass} mt-0!`} onChange={setField('grade_band')} value={filters.grade_band}>
            <option value="">{t('goals.allGrades')}</option>
            {GRADE_BANDS.filter((g) => g.value !== 'any').map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
          </select>
          <select aria-label={t('goals.measuredBy')} className={`${inputClass} mt-0!`} onChange={setField('method')} value={filters.method}>
            <option value="">{t('goals.allMethods')}</option>
            {MEASUREMENT_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </div>
      )}

      {canManage && filters.status === 'active' && indexStatus && indexStatus.active_goals > 0 && (
        <div className={`${cardClass} flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm`}>
          <span>
            {t('goals.ready', { ready: indexStatus.indexed, count: indexStatus.active_goals })}
            {indexStatus.missing_or_stale > 0 && <span className="text-amber-text"> · {t('goals.notReady', { count: indexStatus.missing_or_stale })}</span>}
          </span>
          <button className={`${secondaryButtonClass} text-sm`} disabled={indexBusy} onClick={handleReindex} type="button">
            {indexBusy ? t('goals.preparing') : t('goals.prepare')}
          </button>
          {indexError && <div className="w-full"><Alert>{indexError}</Alert></div>}
        </div>
      )}

      {loadError && <Alert>{loadError}</Alert>}
      {!bank && !loadError && <p className="text-muted">{t('goals.loading')}</p>}
      {bank && goals.length === 0 && (
        <p className={`${cardClass} px-4 py-8 text-center text-muted`}>{t(counts.area_ids.length === 0 ? 'goals.emptyBank' : 'goals.none')}</p>
      )}
      <ul className="space-y-3">{goals.map((g) => card(g))}</ul>
      {goals.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
          <p aria-live="polite">{t('goals.showing', { shown: goals.length, total: bank.total })}</p>
          {bank.total > goals.length && (
            <button aria-busy={moreBusy} className={secondaryButtonClass} disabled={moreBusy} onClick={showMore} type="button">
              {t('goals.showMore', { count: Math.min(PAGE_SIZE, bank.total - goals.length) })}
            </button>
          )}
        </div>
      )}
    </>
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-[1_1_20rem]">
          <h1 className="text-3xl font-bold text-ink">{t(view === 'taxonomy' ? 'goals.areasAndSkills' : 'nav.goals')}</h1>
          <p className="mt-1 text-muted">{t('goals.intro')}</p>
        </div>
        {canManage && (view === 'taxonomy' ? (
          <button className={secondaryButtonClass} onClick={() => setView('goals')} type="button">{t('goals.back')}</button>
        ) : (
          <div className="flex flex-wrap gap-3">
            <button className={secondaryButtonClass} onClick={() => { setWriting(false); setView('taxonomy') }} type="button">{t('goals.areasAndSkills')}</button>
            <Link className={secondaryButtonClass} to="/goals/import">{t('goals.import.open')}</Link>
            <button className={writing ? secondaryButtonClass : primaryButtonClass} onClick={() => { setMessage(null); setWriting(true) }} ref={writeButton} type="button">{t('goals.new')}</button>
          </div>
        ))}
      </div>

      <div aria-live="polite">{message && <Alert tone="success">{message}</Alert>}</div>
      {actionError && <Alert>{actionError}</Alert>}
      {canManage && secondCheck === false && view === 'goals' && (
        <p className="flex items-start gap-2 text-sm text-muted">
          <Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />{t('goals.noSecondCheck')}
        </p>
      )}

      {view === 'taxonomy' && canManage ? (
        <TaxonomyPanel onChanged={() => { setTaxonomyKey((k) => k + 1); refresh() }} taxonomy={taxonomy} />
      ) : (
        <div className={`grid items-start gap-6 ${writing ? 'lg:grid-cols-[minmax(0,1fr)_23rem]' : ''}`}>
          {writing && <WritePanel onCancel={closeForm} onSubmit={handleCreate} taxonomy={taxonomy} />}
          <div className="min-w-0 space-y-4 lg:order-1">
            <form className="flex flex-wrap gap-2 rounded-card border border-line bg-primary-wash p-3" onSubmit={handleSimilar}>
              <input
                aria-label={t('goals.similarLabel')}
                className={`${inputClass} mt-0! min-w-0 flex-[1_1_14rem]`}
                onChange={(e) => setSimilar((s) => ({ ...s, query: e.target.value }))}
                placeholder={t('goals.similarHint')}
                value={similar.query}
              />
              <button className={secondaryButtonClass} disabled={similar.busy || similar.query.trim().length < 3} type="submit">
                {t(similar.busy ? 'goals.searching' : 'goals.findSimilar')}
              </button>
              {similar.results && <button className={quietButtonClass} onClick={() => setSimilar(NO_SEARCH)} type="button">{t('goals.clear')}</button>}
            </form>
            {similar.error && <Alert>{similar.error}</Alert>}

            {similar.results ? (
              <section className="space-y-3">
                <h2 className="font-semibold text-ink">{t('goals.similarTitle')}</h2>
                {similar.results.length === 0 && <p className="text-muted">{t('goals.similarNone')}</p>}
                <ul className="space-y-3">{similar.results.map((h) => card(h.goal, h.score))}</ul>
              </section>
            ) : (
              <>
                <div aria-label={t('goals.area')} className="flex flex-wrap gap-2" role="group">
                  <button aria-pressed={filters.domain === null} className={pillClass(filters.domain === null)} onClick={() => filter({ domain: null, skill: '' })} type="button">
                    {t('goals.allAreas')} <span className="font-normal">{inEveryArea}</span>
                  </button>
                  {areas.map((d) => (
                    <button aria-pressed={filters.domain === d.id} className={pillClass(filters.domain === d.id)} key={d.id} onClick={() => filter({ domain: d.id, skill: '' })} type="button">
                      {d.name} <span className="font-normal">{counts.areas[d.id] ?? 0}</span>
                    </button>
                  ))}
                </div>
                {canManage ? (
                  <>
                    <div aria-label={t('goals.statusLabel')} className="flex flex-wrap gap-x-1 border-b border-line" onKeyDown={onTabKey} role="tablist">
                      {STATUSES.map((s) => (
                        <button
                          aria-controls="goals-panel"
                          aria-selected={filters.status === s}
                          className={`-mb-px min-h-11 border-b-2 px-3 text-sm font-semibold sm:px-4 ${filters.status === s ? 'border-primary text-primary-dark' : 'border-transparent text-muted hover:text-ink'}`}
                          id={`goals-tab-${s}`}
                          key={s}
                          onClick={() => filter({ status: s })}
                          role="tab"
                          tabIndex={filters.status === s ? 0 : -1}
                          type="button"
                        >
                          {t(`goals.status.${s}`)} <span className="font-normal">{counts.statuses[s] ?? 0}</span>
                        </button>
                      ))}
                    </div>
                    <div aria-labelledby={`goals-tab-${filters.status}`} className="space-y-4" id="goals-panel" role="tabpanel">{list}</div>
                  </>
                ) : <div className="space-y-4">{list}</div>}
              </>
            )}
          </div>
        </div>
      )}

      {opened && (
        <GoalDetail canManage={canManage} goalId={opened.id} key={opened.id} onChanged={refresh} onClose={() => setOpened(null)} startEditing={opened.edit} taxonomy={taxonomy} />
      )}
    </div>
  )
}

/** Beside the list on wide screens, above it on small ones. Focus moves here when it opens. */
function WritePanel({ taxonomy, onCancel, onSubmit }) {
  const { t } = useT()
  const heading = useRef(null)
  useEffect(() => { heading.current?.focus() }, [])
  return (
    <section aria-labelledby="write-goal-title" className={`${cardClass} p-5 lg:order-2`}>
      <h2 className="text-lg font-semibold text-ink focus:outline-none" id="write-goal-title" ref={heading} tabIndex={-1}>{t('goals.new')}</h2>
      <p className="mb-4 mt-1 text-sm text-muted">{t('goals.writeIntro')}</p>
      <GoalForm onCancel={onCancel} onSubmit={onSubmit} taxonomy={taxonomy} />
    </section>
  )
}
