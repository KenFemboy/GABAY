import { useState } from 'react'

import useT from '../../../shared/i18n/useT'
import Alert from '../../../shared/components/Alert'
import { inputClass, primaryButtonClass, quietButtonClass, secondaryButtonClass } from '../../../shared/forms/styles'
import { getErrorMessage } from '../../../shared/utils/apiError'
import { DOMAIN_LABELS, FINDING_CATEGORIES, FINDING_DOMAINS } from '../../assessments/constants'

function DomainSelect({ value, onChange, id, label }) {
  return (
    <select aria-label={label} className={`${inputClass} mt-0 text-sm`} id={id} onChange={(e) => onChange(e.target.value || null)} value={value ?? ''}>
      <option value="">—</option>
      {FINDING_DOMAINS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
    </select>
  )
}

/**
 * One finding. `reasons` (from uncertain.js) adds the "!" highlight and says why.
 * Clicking the page reference shows that page of the report on the left.
 */
export function FindingCard({ finding, editable, reasons = [], onSave, onDelete, onShowPage }) {
  const { t } = useT()
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({ text: finding.text, category: finding.category, domain: finding.domain })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const uncertain = reasons.length > 0

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      await onSave(finding.id, form)
      setEditing(false)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className={`rounded-lg border p-3 ${uncertain ? 'border-status-check-fg bg-status-check-bg' : 'border-line bg-surface'}`}>
      {editing ? (
        <div className="space-y-2">
          <label className="sr-only" htmlFor={`f-${finding.id}`}>{t('review.findingText')}</label>
          <textarea className={`${inputClass} mt-0 min-h-20 text-sm`} id={`f-${finding.id}`} maxLength={2000}
            onChange={(e) => setForm((f) => ({ ...f, text: e.target.value }))} value={form.text} />
          <div className="grid gap-2 sm:grid-cols-2">
            <select aria-label={t('review.category')} className={`${inputClass} mt-0 text-sm`}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} value={form.category}>
              {FINDING_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
            <DomainSelect id={`d-${finding.id}`} label={t('review.area')} onChange={(domain) => setForm((f) => ({ ...f, domain }))} value={form.domain} />
          </div>
          {error && <Alert>{error}</Alert>}
          <div className="flex gap-2">
            <button className={`${primaryButtonClass} text-sm`} disabled={busy || !form.text.trim()} onClick={save} type="button">{t('common.save')}</button>
            <button className={`${secondaryButtonClass} text-sm`} onClick={() => setEditing(false)} type="button">{t('common.cancel')}</button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {uncertain && (
            <p className="flex items-center gap-1 text-sm font-medium text-status-check-fg">
              <span aria-hidden="true">!</span>
              {reasons.map((r) => t(`review.reason.${r}`)).join(' ')}
            </p>
          )}
          <p className="text-ink">{finding.text}</p>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
            {finding.domain && <span className="rounded-full bg-canvas px-2 py-0.5">{DOMAIN_LABELS[finding.domain] ?? finding.domain}</span>}
            {finding.origin === 'manual' && <span className="rounded-full bg-canvas px-2 py-0.5">{t('review.addedByHand')}</span>}
            {finding.source_page != null && (
              <button className={`${quietButtonClass} text-sm`} onClick={() => onShowPage(finding.source_page)} type="button">
                {t('review.seePage', { page: finding.source_page })}
              </button>
            )}
          </div>
          {editable && (
            <div className="flex flex-wrap gap-2">
              <button className={`${secondaryButtonClass} text-sm`} onClick={() => { setForm({ text: finding.text, category: finding.category, domain: finding.domain }); setEditing(true) }} type="button">
                {t('common.edit')}
              </button>
              <button className={`${quietButtonClass} text-sm text-error-fg`} onClick={() => onDelete(finding)} type="button">{t('common.remove')}</button>
            </div>
          )}
        </div>
      )}
    </li>
  )
}

export function AddFinding({ category, onAdd }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [domain, setDomain] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  if (!open) {
    return <button className={`${quietButtonClass} text-sm`} onClick={() => setOpen(true)} type="button">+ {t('review.addMissing')}</button>
  }

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      await onAdd({ category, domain, text })
      setText('')
      setDomain(null)
      setOpen(false)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2 rounded-lg border border-dashed border-control-border p-3">
      <label className="sr-only" htmlFor={`add-${category}`}>{t('review.addMissing')}</label>
      <textarea className={`${inputClass} mt-0 min-h-16 text-sm`} id={`add-${category}`} maxLength={2000} onChange={(e) => setText(e.target.value)} value={text} />
      <DomainSelect id={`add-d-${category}`} label={t('review.area')} onChange={setDomain} value={domain} />
      {error && <Alert>{error}</Alert>}
      <div className="flex gap-2">
        <button className={`${primaryButtonClass} text-sm`} disabled={busy || !text.trim()} onClick={submit} type="button">{t('common.add')}</button>
        <button className={`${secondaryButtonClass} text-sm`} onClick={() => setOpen(false)} type="button">{t('common.cancel')}</button>
      </div>
    </div>
  )
}
