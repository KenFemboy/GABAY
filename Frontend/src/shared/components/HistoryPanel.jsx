import { useEffect, useState } from 'react'

import { getRecordHistory } from '../../api/auditApi'
import { ROLE_LABELS } from '../../auth/roles'
import { categoryOf, ENTITY_LABEL, describeDetails, formatTime } from '../../features/audit/format'
import useT from '../i18n/useT'
import { getErrorMessage } from '../utils/apiError'
import Alert from './Alert'

const PAGE = 25

/**
 * Who did what to one record, newest first (Stage 14 audit log).
 * Collapsed by default and loaded only when opened. `showEntity` labels each row with
 * its record type (useful on the learner-wide history, which spans all modules).
 */
export default function HistoryPanel({ entityType, entityId, title = 'History', defaultOpen = false, showEntity = false }) {
  const { t } = useT()
  const [open, setOpen] = useState(defaultOpen)
  const [limit, setLimit] = useState(PAGE)
  const [nonce, setNonce] = useState(0)
  const [result, setResult] = useState({ key: null, items: [], total: 0, error: null })
  const key = `${entityType}:${entityId}:${limit}:${nonce}`

  useEffect(() => {
    if (!open) return undefined
    let active = true
    getRecordHistory(entityType, entityId, { limit })
      .then(({ data }) => { if (active) setResult({ key, items: data.items, total: data.total, error: null }) })
      .catch((err) => { if (active) setResult({ key, items: [], total: 0, error: getErrorMessage(err) }) })
    return () => { active = false }
  }, [open, entityType, entityId, limit, key])

  const loading = open && result.key !== key

  return (
    <section className="rounded-xl border border-line bg-white">
      <div className="flex items-center justify-between gap-2 px-4 py-1">
        <button
          aria-expanded={open}
          className="flex min-h-11 items-center gap-2 text-sm font-semibold text-ink"
          onClick={() => setOpen((o) => !o)}
          type="button"
        >
          <span aria-hidden="true" className="text-muted">{open ? '▾' : '▸'}</span>
          {title}
          {open && !loading && !result.error && <span className="font-normal text-muted">({result.total})</span>}
        </button>
        {open && (
          <button className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline" onClick={() => setNonce((n) => n + 1)} type="button">
            Refresh
          </button>
        )}
      </div>
      {open && (
        <div className="border-t border-line-soft px-4 py-3">
          {result.error && result.key === key && <Alert>{result.error}</Alert>}
          {loading && result.items.length === 0 && <p className="text-sm text-muted">Loading history…</p>}
          {!loading && !result.error && result.items.length === 0 && (
            <p className="text-sm text-muted">No recorded activity yet.</p>
          )}
          {result.items.length > 0 && (
            <ol className="space-y-3">
              {result.items.map((item) => {
                const category = categoryOf(item, t)
                const details = describeDetails(item.details)
                return (
                  <li className="text-sm" key={item.id}>
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <span className="inline-flex items-center gap-1 rounded bg-line-soft px-1.5 py-0.5 text-xs font-medium text-body2">
                        <category.Icon aria-hidden="true" className="h-3 w-3" />
                        {category.label}
                      </span>
                      <span className="font-medium text-ink">{item.summary}</span>
                      {showEntity && item.entity_type && item.entity_type !== 'learner' && (
                        <span className="text-xs text-muted">· {ENTITY_LABEL[item.entity_type] ?? item.entity_type} #{item.entity_id}</span>
                      )}
                    </div>
                    <div className="text-xs text-muted">
                      {item.actor_name}{item.actor_role && ` (${ROLE_LABELS[item.actor_role] ?? item.actor_role})`} · <time dateTime={item.occurred_at}>{formatTime(item.occurred_at)}</time>
                    </div>
                    {details.length > 0 && (
                      <div className="mt-0.5 text-xs text-muted">
                        {details.map((d) => <span className="mr-3 inline-block" key={d.key}><span className="text-muted">{d.label}:</span> {d.value}</span>)}
                      </div>
                    )}
                  </li>
                )
              })}
            </ol>
          )}
          {result.total > result.items.length && !loading && (
            <button className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline" onClick={() => setLimit((l) => Math.min(l + PAGE, 200))} type="button">
              Show older ({result.total - result.items.length} more)
            </button>
          )}
        </div>
      )}
    </section>
  )
}
