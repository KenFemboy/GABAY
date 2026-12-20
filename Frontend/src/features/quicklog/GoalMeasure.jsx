import { Minus, Plus } from 'lucide-react'

import { inputClass } from '../../shared/forms/styles'
import useT from '../../shared/i18n/useT'
import { METHOD_RULES } from '../progress/constants'
import { measureKind } from './measure'

const stepClass = 'flex h-13 w-13 shrink-0 items-center justify-center rounded-control border border-line-strong bg-surface text-primary-dark hover:bg-ground disabled:opacity-50'
const RATINGS = [1, 2, 3, 4]

/** "How did it go?" for one ticked goal. The input follows the goal's measurement type. */
export default function GoalMeasure({ goal, name, value, onChange, error, disabled }) {
  const { t } = useT()
  const kind = measureKind(goal)
  const rule = METHOD_RULES[goal.measurement_method]
  const id = `ql-${goal.id}`
  const errorId = `${id}-error`
  const set = (field) => (e) => onChange({ ...value, [field]: e.target.value })
  const describe = (field) => (error?.field === field ? { 'aria-describedby': errorId, 'aria-invalid': true } : {})
  const counting = kind === 'tally' || (kind === 'count' && !value.percent)
  const total = kind === 'count' ? Number(value.total) || 0 : null
  const top = total ?? rule?.max ?? Infinity
  const step = (by) => {
    const next = (value.count === '' ? 0 : Number(value.count)) + (value.count === '' && by < 0 ? 0 : by)
    onChange({ ...value, count: String(Math.min(Math.max(next, 0), top)) })
  }

  return (
    <fieldset className="border-t border-line-soft pt-4 first:border-t-0 first:pt-0" disabled={disabled}>
      <legend className="float-left mb-2 w-full text-base text-body2">
        <span className="font-semibold text-ink">{name}</span> · {goal.statement}
      </legend>

      {kind === 'count' && rule.allowCorrectTotal && (
        <div className="clear-both mb-3 flex flex-wrap gap-2 text-sm">
          {[[false, t('quicklog.byCount')], [true, t('quicklog.byPercent')]].map(([percent, label]) => (
            <button aria-pressed={value.percent === percent} key={label} onClick={() => onChange({ ...value, percent })} type="button"
              className={`min-h-11 rounded-control border px-3 font-semibold ${value.percent === percent ? 'border-primary bg-primary text-white' : 'border-line-strong bg-surface text-ink'}`}>
              {label}
            </button>
          ))}
        </div>
      )}

      {counting && (
        <div className="clear-both space-y-3">
          <div className="flex items-center justify-center gap-4">
            <button aria-label={t('quicklog.less')} className={stepClass} disabled={disabled || value.count === '0'} onClick={() => step(-1)} type="button"><Minus aria-hidden="true" className="h-6 w-6" /></button>
            <p aria-live="polite" className="min-w-28 text-center">
              <span className="text-4xl font-semibold text-ink tabular-nums">{value.count === '' ? '–' : value.count}</span>
              {total !== null && <span className="text-muted"> {t('quicklog.ofTotal', { total: value.total || '–' })}</span>}
            </p>
            <button aria-label={t('quicklog.more')} className={stepClass} disabled={disabled || (value.count !== '' && Number(value.count) >= top)} onClick={() => step(1)} type="button"><Plus aria-hidden="true" className="h-6 w-6" /></button>
          </div>
          <div className="flex gap-3">
            <label className="min-w-0 flex-1 text-sm font-medium text-body2" htmlFor={`${id}-count`}>
              {rule.allowCorrectTotal ? t('quicklog.correct') : rule.label}
              <input className={inputClass} id={`${id}-count`} inputMode="numeric" min="0" onChange={set('count')} type="number" value={value.count} {...describe('count')} />
            </label>
            {total !== null && (
              <label className="min-w-0 flex-1 text-sm font-medium text-body2" htmlFor={`${id}-total`}>
                {t('quicklog.outOf')}
                <input className={inputClass} id={`${id}-total`} inputMode="numeric" min="1" onChange={set('total')} type="number" value={value.total} {...describe('total')} />
              </label>
            )}
          </div>
        </div>
      )}

      {kind === 'rating' && (
        <div className="clear-both">
          <div aria-label={t('quicklog.rating')} className="flex gap-2" role="group" {...describe('value')}>
            {RATINGS.map((n) => (
              <button aria-label={n === 1 ? `1, ${t('quicklog.notYet')}` : n === 4 ? `4, ${t('quicklog.alone')}` : undefined} aria-pressed={value.value === String(n)}
                className={`min-h-12 flex-1 rounded-control border text-base font-semibold ${value.value === String(n) ? 'border-primary bg-primary text-white' : 'border-line-strong bg-surface text-ink hover:bg-ground'}`}
                id={n === 1 ? `${id}-value` : undefined} key={n} onClick={() => onChange({ ...value, value: String(n) })} type="button">{n}</button>
            ))}
          </div>
          <div aria-hidden="true" className="mt-1.5 flex justify-between text-sm text-muted"><span>{t('quicklog.notYet')}</span><span>{t('quicklog.alone')}</span></div>
        </div>
      )}

      {(kind === 'number' || (kind === 'count' && value.percent)) && (
        <label className="clear-both block text-sm font-medium text-body2" htmlFor={`${id}-value`}>
          {rule?.label ?? t('quicklog.value')}
          <input className={inputClass} id={`${id}-value`} inputMode="decimal" max={rule?.max} min={rule?.min} onChange={set('value')} step={rule?.step ?? 'any'} type="number" value={value.value} {...describe('value')} />
        </label>
      )}

      {error && <p className="mt-2 text-sm text-danger-text" id={errorId}>{error.text}</p>}
    </fieldset>
  )
}
