import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { exportAuditCsv, getAuditOptions, listAudit } from '../../api/auditApi'
import { ROLES } from '../../auth/roles'
import useAuth from '../../auth/useAuth'
import Alert from '../../shared/components/Alert'
import { cardClass, inputClass, primaryButtonClass, quietButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import useT from '../../shared/i18n/useT'
import { getErrorMessage } from '../../shared/utils/apiError'
import AuditEntry from './AuditEntry'
import { ENTITY_LABEL, groupByDay, unusualIds } from './format'

const PAGE_SIZE = 50
const EMPTY = { from: '', to: '', category: '', action: '', actor: '', learner_id: '', entity_type: '', entity_id: '', q: '' }
const MORE = ['action', 'entity_type', 'entity_id', 'learner_id']
const KNOWN_CATEGORIES = ['auth', 'admin', 'access', 'change', 'approval', 'ai']

const clean = (filters) => Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== '' && v != null))
const labelClass = 'block text-sm font-medium text-body2'

/** Audit log viewer: System Admin sees everything; the SNED Coordinator sees learner and record events. */
export default function AuditPage() {
  const { t, lang } = useT()
  const { user } = useAuth()
  const locale = lang === 'fil' ? 'fil-PH' : 'en-PH'
  const [searchParams] = useSearchParams()
  const [form, setForm] = useState(() => ({ ...EMPTY, ...Object.fromEntries([...searchParams].filter(([k]) => k in EMPTY)) }))
  const [applied, setApplied] = useState(form)
  const [moreOpen, setMoreOpen] = useState(() => MORE.some((name) => form[name]))
  const [options, setOptions] = useState(null)
  const [result, setResult] = useState({ key: null, items: [], total: 0, error: null })
  const [adding, setAdding] = useState({ busy: false, error: null })
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState(null)
  const key = JSON.stringify(clean(applied))

  useEffect(() => {
    let active = true
    getAuditOptions().then(({ data }) => { if (active) setOptions(data) }).catch(() => {})
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    listAudit({ ...JSON.parse(key), offset: 0, limit: PAGE_SIZE })
      .then(({ data }) => { if (active) setResult({ key, items: data.items, total: data.total, error: null }) })
      .catch((err) => { if (active) setResult({ key, items: [], total: 0, error: getErrorMessage(err) }) })
    return () => { active = false }
  }, [key])

  const loading = result.key !== key
  const accounts = useMemo(() => new Map((options?.actors ?? []).map((a) => [a.id, a.name])), [options])
  const days = useMemo(() => groupByDay(result.items, t, locale), [result.items, t, locale])
  const unusual = useMemo(() => unusualIds(result.items), [result.items])
  const left = result.total - result.items.length

  const set = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }))
  const apply = (next) => { setForm(next); setApplied(next); setAdding({ busy: false, error: null }) }
  const filterLearner = (id) => { setMoreOpen(true); apply({ ...form, learner_id: String(id) }) }

  const showMore = async () => {
    setAdding({ busy: true, error: null })
    try {
      const { data } = await listAudit({ ...clean(applied), offset: result.items.length, limit: PAGE_SIZE })
      // New entries may have arrived since, which shifts the list: skip the ones already shown.
      setResult((now) => {
        if (now.key !== key) return now
        const shown = new Set(now.items.map((row) => row.id))
        return { ...now, items: [...now.items, ...data.items.filter((row) => !shown.has(row.id))], total: data.total }
      })
      setAdding({ busy: false, error: null })
    } catch (err) {
      setAdding({ busy: false, error: getErrorMessage(err) })
    }
  }

  const handleExport = async () => {
    setExporting(true)
    setExportError(null)
    try {
      const { data } = await exportAuditCsv(clean(applied))
      const url = URL.createObjectURL(data)
      const a = document.createElement('a')
      a.href = url
      a.download = `gabay-audit-${new Date().toISOString().slice(0, 10)}.csv`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setExportError(getErrorMessage(err))
    } finally {
      setExporting(false)
    }
  }

  const select = (name, label, all, entries) => (
    <label className={labelClass}>{label}
      <select className={inputClass} onChange={set(name)} value={form[name]}>
        <option value="">{all}</option>
        {entries.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 flex-[1_1_20rem]">
          <h1 className="text-3xl font-bold text-ink">{t('nav.audit')}</h1>
          <p className="mt-1 text-muted">
            {t(user.role === ROLES.SYSTEM_ADMIN ? 'audit.intro.all' : 'audit.intro.records')} {t('audit.locked')}
          </p>
        </div>
        <button className={secondaryButtonClass} disabled={exporting} onClick={handleExport} type="button">
          {t(exporting ? 'audit.downloading' : 'audit.download')}
        </button>
      </div>
      {exportError && <Alert>{exportError}</Alert>}

      <form className={`${cardClass} space-y-3 p-4`} onSubmit={(e) => { e.preventDefault(); apply(form) }}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_1.4fr]">
          <label className={labelClass}>{t('audit.from')}
            <input className={inputClass} onChange={set('from')} type="date" value={form.from} />
          </label>
          <label className={labelClass}>{t('audit.to')}
            <input className={inputClass} onChange={set('to')} type="date" value={form.to} />
          </label>
          {select('actor', t('audit.who'), t('audit.anyone'), (options?.actors ?? []).map((a) => [a.id, a.name]))}
          {select('category', t('audit.what'), t('audit.everything'),
            (options?.categories ?? KNOWN_CATEGORIES).map((c) => [c, KNOWN_CATEGORIES.includes(c) ? t(`audit.filter.${c}`) : c]))}
          <label className={labelClass}>{t('audit.search')}
            <input className={inputClass} maxLength={100} onChange={set('q')} placeholder={t('audit.searchHint')} type="search" value={form.q} />
          </label>
        </div>
        {moreOpen && (
          <div className="grid gap-3 sm:grid-cols-3" id="audit-more">
            {select('action', t('audit.action'), t('audit.allActions'), (options?.actions ?? []).map((a) => [a, a.replace('.', ': ').replace(/_/g, ' ')]))}
            {select('entity_type', t('audit.recordType'), t('audit.allRecords'), (options?.entity_types ?? []).map((e) => [e, ENTITY_LABEL[e] ?? e]))}
            <label className={labelClass}>{t('audit.learnerId')}
              <input className={inputClass} inputMode="numeric" onChange={set('learner_id')} placeholder={t('audit.any')} value={form.learner_id} />
            </label>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button className={primaryButtonClass} type="submit">{t('audit.show')}</button>
          <button className={secondaryButtonClass} onClick={() => apply(EMPTY)} type="button">{t('audit.clear')}</button>
          <button aria-controls="audit-more" aria-expanded={moreOpen} className={quietButtonClass} onClick={() => setMoreOpen((o) => !o)} type="button">
            {t('audit.more')}
          </button>
        </div>
      </form>

      {result.error && !loading && <Alert>{result.error}</Alert>}
      {loading && result.items.length === 0 && <p className="text-muted">{t('audit.loading')}</p>}
      {!loading && !result.error && result.items.length === 0 && (
        <p className={`${cardClass} px-4 py-6 text-center text-muted`}>{t('audit.none')}</p>
      )}

      {days.map((day) => (
        <section aria-labelledby={`audit-day-${day.key}`} key={day.key}>
          <h2 className="mb-2 font-semibold text-ink" id={`audit-day-${day.key}`}>{day.heading}</h2>
          <ol className={`${cardClass} divide-y divide-line-soft`}>
            {day.items.map((row) => (
              <AuditEntry accounts={accounts} key={row.id} locale={locale} onLearner={filterLearner} role={user.role} row={row} unusual={unusual.has(row.id)} />
            ))}
          </ol>
        </section>
      ))}

      {adding.error && <Alert>{adding.error}</Alert>}
      {result.items.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-muted">
          <p aria-live="polite">{t('audit.showing', { shown: result.items.length, total: result.total })}</p>
          {left > 0 && (
            <button className={secondaryButtonClass} disabled={adding.busy || loading} onClick={showMore} type="button">
              {adding.busy ? t('audit.loading') : t('audit.showMore', { count: Math.min(PAGE_SIZE, left) })}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
