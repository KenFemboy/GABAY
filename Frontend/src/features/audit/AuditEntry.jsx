import { TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { ROLE_LABELS } from '../../auth/roles'
import useT from '../../shared/i18n/useT'
import { categoryOf, changedFields, changesOf, describeDetails, ENTITY_LABEL, formatClock, recordLink, sentenceParts } from './format'

const linkClass = 'inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline'

/** One audit entry: time, a plain sentence, what changed, and its type. */
export default function AuditEntry({ row, role, locale, accounts, unusual, onLearner }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const { Icon, label } = categoryOf(row, t)
  const changes = changesOf(row, t)
  const fields = changes.length === 0 ? changedFields(row) : []
  const link = recordLink(row, role)
  const entity = row.entity_type && `${ENTITY_LABEL[row.entity_type] ?? row.entity_type}${row.entity_id == null ? '' : ` #${row.entity_id}`}`
  const version = row.category === 'ai' && row.details?.model_version
  const detailsId = `audit-${row.id}`

  return (
    <li className="grid gap-x-4 gap-y-1 px-4 py-3 sm:px-5 lg:grid-cols-[5rem_1fr_auto]">
      <time className="text-sm text-muted lg:pt-0.5" dateTime={row.occurred_at}>{formatClock(row.occurred_at, locale)}</time>
      <div className="min-w-0">
        <p className="wrap-break-word text-ink">
          {sentenceParts(row, t, accounts).map((part, i) => (
            part.strong ? <strong className="font-semibold" key={i}>{part.text}</strong> : <span key={i}>{part.text}</span>
          ))}
        </p>
        {fields.length > 0 && <p className="text-sm text-muted">{t('audit.changedFields', { fields: fields.join(', ') })}</p>}
        {version && <p className="text-sm text-muted">{t('audit.version', { version })}</p>}
        {changes.length > 0 && (
          <div className="mt-2 grid max-w-xl gap-2 sm:grid-cols-2">
            {[['before', 'bg-danger-tint text-danger-text'], ['after', 'bg-primary-tint text-primary-dark']].map(([side, look]) => (
              <div className={`rounded-control px-3 py-2 text-sm ${look}`} key={side}>
                <p className="text-xs font-semibold uppercase">{t(`audit.${side}`)}</p>
                {changes.map((change) => <p key={change.key}>{change[side]}</p>)}
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-4">
          {link && <Link className={linkClass} to={link}>{entity}</Link>}
          {row.learner_id != null && (
            <button className={linkClass} onClick={() => onLearner(row.learner_id)} type="button">{t('audit.onlyLearner')}</button>
          )}
          <button aria-controls={detailsId} aria-expanded={open} className={linkClass} onClick={() => setOpen((o) => !o)} type="button">
            {t(open ? 'audit.hideDetails' : 'audit.details')}
          </button>
        </div>
        {open && (
          <dl className="mt-1 grid gap-x-6 gap-y-1 rounded-control bg-ground px-3 py-2 text-sm lg:grid-cols-2" id={detailsId}>
            {[
              ...(row.actor_role ? [{ key: 'actor_role', label: t('audit.role'), value: ROLE_LABELS[row.actor_role] ?? row.actor_role }] : []),
              ...(entity && !link ? [{ key: 'entity', label: t('audit.recordType'), value: entity }] : []),
              ...describeDetails(row.details),
              { key: 'ip', label: t('audit.ip'), value: row.ip_address ?? '—' },
              { key: 'request', label: t('audit.requestId'), value: row.request_id ?? '—' },
              { key: 'browser', label: t('audit.browser'), value: row.user_agent ?? '—' },
            ].map((d) => (
              <div className="wrap-anywhere min-w-0" key={d.key}>
                <dt className="inline text-muted">{d.label}: </dt>
                <dd className="inline text-body2">{d.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <div className="flex flex-wrap items-start gap-2 lg:justify-end">
        {unusual && (
          <span className="inline-flex min-h-7 items-center gap-1.5 rounded-full bg-danger-tint px-3 text-sm font-semibold text-danger-text">
            <TriangleAlert aria-hidden="true" className="h-4 w-4" />
            {t('audit.unusual')}
          </span>
        )}
        <span className="inline-flex min-h-7 items-center gap-1.5 rounded-full bg-line-soft px-3 text-sm font-medium text-body2">
          <Icon aria-hidden="true" className="h-4 w-4" />
          {label}
        </span>
      </div>
    </li>
  )
}
