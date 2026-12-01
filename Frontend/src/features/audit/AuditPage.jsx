import { Fragment, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { exportAuditCsv, getAuditOptions, listAudit } from '../../api/auditApi'
import { ROLE_LABELS, ROLES } from '../../auth/roles'
import useAuth from '../../auth/useAuth'
import Alert from '../../shared/components/Alert'
import { inputClass, primaryButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import { getErrorMessage } from '../../shared/utils/apiError'
import { CATEGORY, ENTITY_LABEL, describeDetails, formatTime, recordLink } from './format'
import useT from '../../shared/i18n/useT'

const PAGE_SIZE = 50
const EMPTY = { from: '', to: '', category: '', action: '', actor: '', learner_id: '', entity_type: '', entity_id: '', q: '' }

const clean = (filters) => Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== '' && v != null))

/** Audit log viewer: System Admin sees everything; the SNED Coordinator sees learner and record events. */
export default function AuditPage() {
  const { t } = useT()
  const { user } = useAuth()
  const isAdmin = user.role === ROLES.SYSTEM_ADMIN
  const [searchParams] = useSearchParams()
  const [form, setForm] = useState(() => ({ ...EMPTY, ...Object.fromEntries([...searchParams].filter(([k]) => k in EMPTY)) }))
  const [applied, setApplied] = useState(form)
  const [offset, setOffset] = useState(0)
  const [options, setOptions] = useState(null)
  const [result, setResult] = useState({ key: null, items: [], total: 0, error: null })
  const [expanded, setExpanded] = useState(() => new Set())
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState(null)

  const params = { ...clean(applied), offset, limit: PAGE_SIZE }
  const key = JSON.stringify(params)

  useEffect(() => {
    let active = true
    getAuditOptions().then(({ data }) => { if (active) setOptions(data) }).catch(() => {})
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    listAudit(JSON.parse(key))
      .then(({ data }) => { if (active) setResult({ key, items: data.items, total: data.total, error: null }) })
      .catch((err) => { if (active) setResult({ key, items: [], total: 0, error: getErrorMessage(err) }) })
    return () => { active = false }
  }, [key])

  const loading = result.key !== key
  const set = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }))
  const apply = (next) => { setApplied(next); setOffset(0); setExpanded(new Set()) }
  const toggle = (id) => setExpanded((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const filterLearner = (id) => { const next = { ...form, learner_id: String(id) }; setForm(next); apply(next) }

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">{t('nav.audit')}</h1>
          <p className="mt-1 text-slate-600">
            {isAdmin
              ? 'Every recorded event: sign-ins, account changes, sensitive views, record changes, approvals and AI decisions.'
              : 'Learner and record events: sensitive views, changes, approvals and AI decisions.'}
            {' '}Entries cannot be edited or deleted.
          </p>
        </div>
        <button className={secondaryButtonClass} disabled={exporting} onClick={handleExport} type="button">
          {exporting ? 'Exporting…' : 'Export CSV'}
        </button>
      </div>
      {exportError && <Alert>{exportError}</Alert>}

      <section className="rounded-xl bg-white shadow">
        <form
          className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-4"
          onSubmit={(e) => { e.preventDefault(); apply(form) }}
        >
          <label className="text-xs text-slate-600">From
            <input className={inputClass} onChange={set('from')} type="date" value={form.from} />
          </label>
          <label className="text-xs text-slate-600">To
            <input className={inputClass} onChange={set('to')} type="date" value={form.to} />
          </label>
          <label className="text-xs text-slate-600">Type
            <select className={inputClass} onChange={set('category')} value={form.category}>
              <option value="">All types</option>
              {(options?.categories ?? []).map((c) => <option key={c} value={c}>{CATEGORY[c]?.label ?? c}</option>)}
            </select>
          </label>
          <label className="text-xs text-slate-600">Action
            <select className={inputClass} onChange={set('action')} value={form.action}>
              <option value="">All actions</option>
              {(options?.actions ?? []).map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </label>
          <label className="text-xs text-slate-600">Staff member
            <select className={inputClass} onChange={set('actor')} value={form.actor}>
              <option value="">Anyone</option>
              {(options?.actors ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label className="text-xs text-slate-600">Record type
            <select className={inputClass} onChange={set('entity_type')} value={form.entity_type}>
              <option value="">All records</option>
              {(options?.entity_types ?? []).map((t) => <option key={t} value={t}>{ENTITY_LABEL[t] ?? t}</option>)}
            </select>
          </label>
          <label className="text-xs text-slate-600">Learner ID
            <input className={inputClass} inputMode="numeric" onChange={set('learner_id')} placeholder="Any" value={form.learner_id} />
          </label>
          <label className="text-xs text-slate-600">Search
            <input className={inputClass} maxLength={100} onChange={set('q')} placeholder="Summary, action or name" value={form.q} />
          </label>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
            <button className={primaryButtonClass} type="submit">Apply filters</button>
            <button className={secondaryButtonClass} onClick={() => { setForm(EMPTY); apply(EMPTY) }} type="button">Clear</button>
          </div>
        </form>

        {result.error && result.key === key && <div className="p-4"><Alert>{result.error}</Alert></div>}

        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">When</th>
                <th className="px-4 py-3 font-medium">Who</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">What</th>
                <th className="px-4 py-3 font-medium">Record</th>
                <th className="px-4 py-3 font-medium">IP address</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && result.items.length === 0 && (
                <tr><td className="px-4 py-6 text-center text-slate-500" colSpan={7}>Loading…</td></tr>
              )}
              {!loading && !result.error && result.items.length === 0 && (
                <tr><td className="px-4 py-6 text-center text-slate-500" colSpan={7}>No audit entries match these filters.</td></tr>
              )}
              {result.items.map((row) => {
                const category = CATEGORY[row.category] ?? { label: row.category, className: 'bg-slate-100 text-slate-700' }
                const link = recordLink(row)
                const open = expanded.has(row.id)
                return (
                  <Fragment key={row.id}>
                    <tr className="align-top">
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600"><time dateTime={row.occurred_at}>{formatTime(row.occurred_at)}</time></td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{row.actor_name}</div>
                        {row.actor_role && <div className="text-xs text-slate-500">{ROLE_LABELS[row.actor_role] ?? row.actor_role}</div>}
                      </td>
                      <td className="px-4 py-3"><span className={`rounded px-1.5 py-0.5 text-xs font-medium ${category.className}`}>{category.label}</span></td>
                      <td className="px-4 py-3">
                        <div className="text-slate-900">{row.summary}</div>
                        <div className="font-mono text-xs text-slate-500">{row.action}</div>
                      </td>
                      <td className="px-4 py-3">
                        {row.entity_type && (
                          <div>
                            {link ? <Link className="text-indigo-700 hover:underline" to={link}>{ENTITY_LABEL[row.entity_type] ?? row.entity_type} #{row.entity_id}</Link>
                              : <span>{ENTITY_LABEL[row.entity_type] ?? row.entity_type}{row.entity_id != null && ` #${row.entity_id}`}</span>}
                          </div>
                        )}
                        {row.learner_id != null && (
                          <button className="text-xs text-slate-500 hover:text-indigo-700 hover:underline" onClick={() => filterLearner(row.learner_id)} title="Show only this learner" type="button">
                            {row.learner_code ?? `Learner #${row.learner_id}`}{row.learner_name && ` · ${row.learner_name}`}
                          </button>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-500">{row.ip_address ?? '—'}</td>
                      <td className="px-4 py-3 text-right">
                        <button aria-expanded={open} className="text-xs font-medium text-indigo-600 hover:underline" onClick={() => toggle(row.id)} type="button">
                          {open ? 'Hide' : 'Details'}
                        </button>
                      </td>
                    </tr>
                    {open && (
                      <tr className="bg-slate-50">
                        <td className="px-4 py-3 text-xs text-slate-600" colSpan={7}>
                          <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
                            {describeDetails(row.details).map((d) => (
                              <div key={d.key}><dt className="inline text-slate-400">{d.label}: </dt><dd className="inline text-slate-700">{d.value}</dd></div>
                            ))}
                            <div><dt className="inline text-slate-400">request id: </dt><dd className="inline font-mono">{row.request_id ?? '—'}</dd></div>
                            <div className="sm:col-span-2"><dt className="inline text-slate-400">browser: </dt><dd className="inline">{row.user_agent ?? '—'}</dd></div>
                          </dl>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-500">
          <span>
            {result.total === 0 ? 'No entries' : `${offset + 1}–${Math.min(offset + PAGE_SIZE, result.total)} of ${result.total}`}
          </span>
          <div className="flex gap-2">
            <button className={`${secondaryButtonClass} px-3 py-1 text-sm`} disabled={offset === 0 || loading} onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))} type="button">Newer</button>
            <button className={`${secondaryButtonClass} px-3 py-1 text-sm`} disabled={offset + PAGE_SIZE >= result.total || loading} onClick={() => setOffset((o) => o + PAGE_SIZE)} type="button">Older</button>
          </div>
        </div>
      </section>
    </div>
  )
}
