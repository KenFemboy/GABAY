import { Plus, Search, SlidersHorizontal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { createLearner, listLearners } from '../../api/learnersApi'
import useAuth from '../../auth/useAuth'
import Alert from '../../shared/components/Alert'
import Button from '../../shared/components/Button'
import Card from '../../shared/components/Card'
import PageHeader from '../../shared/components/PageHeader'
import { inputClass } from '../../shared/forms/styles'
import useMediaQuery from '../../shared/hooks/useMediaQuery'
import useT from '../../shared/i18n/useT'
import { getErrorMessage } from '../../shared/utils/apiError'
import { GRADE_LEVELS, LEARNER_EDITOR_ROLES, STATUS_OPTIONS } from './constants'
import LearnerForm from './LearnerForm'
import { LearnerCards, LearnersTable } from './LearnerRows'
import { hasNextSteps, STEP_KEYS } from './learnerSteps'

const PAGE_SIZE = 25
const FILTERS = { search: '', grade_level: '', adviser: '', step: '', status: 'active', section: '', school_year: '' }

function Select({ label, className = '', children, ...rest }) {
  return <select aria-label={label} className={`${inputClass} mt-0! w-auto! min-w-0 flex-1 basis-32 ${className}`} {...rest}>{children}</select>
}

export default function LearnersPage() {
  const { t } = useT()
  const { user } = useAuth()
  const navigate = useNavigate()
  const phone = useMediaQuery('(max-width: 639px)')
  const canEdit = LEARNER_EDITOR_ROLES.includes(user.role)
  const nextSteps = hasNextSteps(user.role)

  const [filters, setFilters] = useState(FILTERS)
  const [sort, setSort] = useState(nextSteps ? 'needs_action' : 'name')
  const [moreFilters, setMoreFilters] = useState(false)
  const [offset, setOffset] = useState(0)
  const [data, setData] = useState({ items: [], total: 0, needs_action: null, advisers: [] })
  const [loadState, setLoadState] = useState({ loading: true, error: null })
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    let active = true
    const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v.trim()))
    const timer = setTimeout(() => {
      setLoadState((s) => ({ ...s, loading: true }))
      listLearners({ ...params, sort, offset, limit: PAGE_SIZE })
        .then(({ data: result }) => {
          if (!active) return
          setData(result)
          setLoadState({ loading: false, error: null })
        })
        .catch((err) => {
          if (active) setLoadState({ loading: false, error: getErrorMessage(err) })
        })
    }, 250)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [filters, sort, offset])

  const setFilter = (field) => (e) => {
    setOffset(0)
    setFilters((f) => ({ ...f, [field]: e.target.value }))
  }

  const handleCreate = async (payload) => {
    const { data: created } = await createLearner(payload)
    navigate(`/learners/${created.id}`, { state: { message: `Created ${created.full_name}.` } })
  }

  const changed = Object.keys(FILTERS).some((k) => filters[k] !== FILTERS[k])
  const pageEnd = Math.min(offset + PAGE_SIZE, data.total)
  const empty = !loadState.error && data.items.length === 0
  const emptyText = loadState.loading ? 'learners.loading' : changed ? 'learners.noMatch' : canEdit ? 'learners.noneEdit' : 'learners.noneRead'
  const Rows = phone ? LearnerCards : LearnersTable

  return (
    <div className="space-y-6">
      <PageHeader
        actions={canEdit && !creating && <Button icon={Plus} onClick={() => setCreating(true)}>{t('learners.add')}</Button>}
        subtitle={loadState.loading && empty ? t('learners.introRead') : (
          <>
            {t(filters.status === 'active' ? 'learners.countActive' : 'learners.count', { count: data.total })}
            {data.needs_action > 0 && <> · <strong className="font-semibold text-amber-text">{t('learners.needYou', { count: data.needs_action })}</strong></>}
          </>
        )}
        title={t('nav.learners')}
      />

      {creating && (
        <Card>
          <h2 className="mb-4 text-lg font-semibold text-ink">{t('learners.new')}</h2>
          <LearnerForm onCancel={() => setCreating(false)} onSubmit={handleCreate} />
        </Card>
      )}

      <Card className="space-y-3" role="search">
        <div className="flex flex-wrap gap-2.5">
          <div className="relative min-w-0 flex-2 basis-60">
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-muted" />
            <input aria-label={t('learners.searchLabel')} className={`${inputClass} mt-0! pl-10!`} onChange={setFilter('search')} placeholder={t('learners.searchPlaceholder')} type="search" value={filters.search} />
          </div>
          <Select label={t('learners.filter.grade')} onChange={setFilter('grade_level')} value={filters.grade_level}>
            <option value="">{t('learners.filter.allGrades')}</option>
            {GRADE_LEVELS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
          </Select>
          <Select label={t('learners.filter.adviser')} onChange={setFilter('adviser')} value={filters.adviser}>
            <option value="">{t('learners.filter.allAdvisers')}</option>
            {data.advisers.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
          <Select label={t('learners.filter.step')} onChange={setFilter('step')} value={filters.step}>
            <option value="">{t('learners.filter.anyStep')}</option>
            {STEP_KEYS.map((key, i) => <option key={key} value={key}>{t('learners.stepOf', { number: i + 1, step: t(`tracker.step.${key}`) })}</option>)}
            <option value="done">{t('learners.filter.allDone')}</option>
          </Select>
          <Select label={t('learners.filter.status')} onChange={setFilter('status')} value={filters.status}>
            <option value="">{t('learners.filter.allStatuses')}</option>
            {STATUS_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </Select>
        </div>
        {moreFilters && (
          <div className="flex flex-wrap gap-2.5" id="more-learner-filters">
            <input aria-label={t('learners.filter.section')} className={`${inputClass} mt-0! w-auto! flex-1 basis-44`} onChange={setFilter('section')} placeholder={t('learners.filter.section')} value={filters.section} />
            <input aria-label={t('learners.filter.schoolYear')} className={`${inputClass} mt-0! w-auto! flex-1 basis-44`} onChange={setFilter('school_year')} placeholder={t('learners.filter.schoolYearExample')} value={filters.school_year} />
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            <Button aria-controls="more-learner-filters" aria-expanded={moreFilters} className="text-sm" icon={SlidersHorizontal} onClick={() => setMoreFilters((v) => !v)} variant="ghost">
              {t('learners.filter.more')}
            </Button>
            {changed && (
              <Button className="text-sm" onClick={() => { setOffset(0); setFilters(FILTERS) }} variant="ghost">{t('learners.filter.clear')}</Button>
            )}
          </div>
          {nextSteps && (
            <label className="flex items-center gap-2 text-sm text-body2">
              {t('learners.sortBy')}
              <select className={`${inputClass} mt-0! w-auto!`} onChange={(e) => { setOffset(0); setSort(e.target.value) }} value={sort}>
                <option value="needs_action">{t('learners.sort.needsAction')}</option>
                <option value="name">{t('learners.sort.name')}</option>
              </select>
            </label>
          )}
        </div>
      </Card>

      {loadState.error && <Alert>{loadState.error}</Alert>}

      <Card padded={false}>
        {empty
          ? <p className="px-4 py-8 text-center text-muted">{t(emptyText)}</p>
          : <Rows learners={data.items} nextSteps={nextSteps} />}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft px-4 py-3 sm:px-5">
          <p aria-live="polite" className="text-sm text-muted">
            {data.total === 0 ? t('learners.count', { count: 0 }) : t('learners.showing', { from: offset + 1, to: pageEnd, total: data.total })}
            {nextSteps && sort === 'needs_action' && data.total > 0 && ` · ${t('learners.sortedByNeed')}`}
          </p>
          {data.total > PAGE_SIZE && (
            <div className="flex gap-2">
              <Button className="text-sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))} variant="secondary">{t('learners.previous')}</Button>
              <Button className="text-sm" disabled={pageEnd >= data.total} onClick={() => setOffset(offset + PAGE_SIZE)} variant="secondary">{t('learners.nextPage')}</Button>
            </div>
          )}
        </div>
      </Card>
    </div>
  )
}
