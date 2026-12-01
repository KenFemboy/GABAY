import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { getActiveIep, listEntries, quickLog } from '../../api/ilawApi'
import { getLearner } from '../../api/learnersApi'
import useT from '../../shared/i18n/useT'
import Alert from '../../shared/components/Alert'
import { inputClass, primaryButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import { getErrorMessage, getFieldErrors } from '../../shared/utils/apiError'
import { METHOD_RULES } from '../progress/constants'

const todayIso = () => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
const clampDate = (iso, start, end) => (end && iso > end ? end : start && iso < start ? start : iso)
const EMPTY = { title: '', description: '', response: '', value: '', outOf: '', correct: '', total: '', note: '' }

/**
 * Step 5 "Log the week" (guide §7.5): one phone-friendly form that saves the activity (ILAW),
 * links it to the chosen goal and records the progress, in one request.
 */
export default function QuickLogPage() {
  const { learnerId } = useParams()
  return <QuickLog key={learnerId} learnerId={learnerId} />
}

function QuickLog({ learnerId }) {
  const { t } = useT()
  const [load, setLoad] = useState({ loading: true, error: null })
  const [learner, setLearner] = useState(null)
  const [iep, setIep] = useState(null)
  const [recent, setRecent] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [date, setDate] = useState(todayIso())
  const [goalId, setGoalId] = useState(null)
  const [mode, setMode] = useState('ct')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const [saved, setSaved] = useState(null)

  useEffect(() => {
    let active = true
    Promise.all([getLearner(learnerId), getActiveIep(learnerId), listEntries(learnerId, { limit: 30 }).catch(() => ({ data: { items: [] } }))])
      .then(([l, a, e]) => {
        if (!active) return
        setLearner(l.data)
        setIep(a.data.iep)
        if (a.data.iep) {
          setGoalId(a.data.iep.goals[0]?.id ?? null)
          setDate(clampDate(todayIso(), a.data.iep.start_date, a.data.iep.end_date))
        }
        setRecent([...new Set(e.data.items.map((x) => x.title))].slice(0, 5))
        setLoad({ loading: false, error: null })
      })
      .catch((err) => { if (active) setLoad({ loading: false, error: getErrorMessage(err) }) })
    return () => { active = false }
  }, [learnerId])

  if (load.loading) return <p className="text-muted">{t('common.loading')}</p>
  if (load.error) return <Alert>{load.error}</Alert>

  const back = `/learners/${learnerId}?tab=progress`
  if (!iep) {
    return (
      <div className="mx-auto max-w-md space-y-4">
        <Alert tone="info">{t('quicklog.noIep')}</Alert>
        <Link className={secondaryButtonClass} to={`/learners/${learnerId}`}>{t('review.back')}</Link>
      </div>
    )
  }

  const goal = iep.goals.find((g) => g.id === goalId)
  const rule = goal ? METHOD_RULES[goal.measurement_method] : null
  const useCorrectTotal = Boolean(rule?.allowCorrectTotal && mode === 'ct')
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const num = (v) => (v === '' ? null : Number(v))

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setFieldErrors({})
    const measured = useCorrectTotal ? { correct: num(form.correct), total: num(form.total) }
      : { value: num(form.value), out_of: rule?.needsOutOf ? num(form.outOf) : null }
    try {
      await quickLog(learnerId, {
        activity_date: date, title: form.title, description: form.description || form.title,
        learner_response: form.response || null, iep_goal_id: goalId, note: form.note || null, ...measured,
      })
      setSaved(goal)
    } catch (err) {
      setError(getErrorMessage(err))
      setFieldErrors(getFieldErrors(err))
    } finally {
      setBusy(false)
    }
  }

  if (saved) {
    return (
      <div className="mx-auto max-w-md space-y-4">
        <p className="rounded-xl bg-status-done-bg p-4 text-status-done-fg" role="status">
          ✓ {t('quicklog.saved', { goal: saved.goal_code ?? saved.statement.slice(0, 40) })}
        </p>
        <div className="flex flex-col gap-2">
          <button className={`${primaryButtonClass} w-full`} onClick={() => { setForm(EMPTY); setSaved(null) }} type="button">{t('quicklog.another')}</button>
          <Link className={`${secondaryButtonClass} w-full`} to={back}>{t('review.back')}</Link>
        </div>
      </div>
    )
  }

  const label = 'block font-medium text-ink'
  const fieldError = (name) => fieldErrors[name] && <span className="mt-1 block text-sm text-error-fg">{fieldErrors[name]}</span>
  return (
    <form className="mx-auto max-w-md space-y-5" noValidate onSubmit={submit}>
      <header>
        <Link className="text-sm text-primary hover:underline" to={back}>← {t('review.back')}</Link>
        <h1 className="mt-1 text-2xl font-bold text-ink">{t('quicklog.title')}</h1>
        <p className="text-muted">{t('quicklog.for', { name: learner.full_name })}</p>
      </header>

      <label className={label}>
        {t('quicklog.date')}
        <input className={inputClass} max={iep.end_date ?? undefined} min={iep.start_date ?? undefined} onChange={(e) => setDate(e.target.value)} required type="date" value={date} />
        {fieldError('activity_date')}
      </label>

      <div>
        <label className={label} htmlFor="ql-title">{t('quicklog.what')}</label>
        {recent.length > 0 && (
          <div aria-label={t('quicklog.recent')} className="mt-1 flex flex-wrap gap-2" role="group">
            {recent.map((title) => (
              <button className="min-h-11 rounded-full border border-control-border bg-surface px-3 text-sm hover:bg-canvas" key={title}
                onClick={() => setForm((f) => ({ ...f, title }))} type="button">{title}</button>
            ))}
          </div>
        )}
        <input className={inputClass} id="ql-title" maxLength={150} onChange={set('title')} required value={form.title} />
        {fieldError('title')}
      </div>

      <label className={label}>
        {t('quicklog.describe')}
        <textarea className={`${inputClass} min-h-20`} maxLength={5000} onChange={set('description')} value={form.description} />
      </label>

      <fieldset>
        <legend className={label}>{t('quicklog.goal')}</legend>
        <div className="mt-2 space-y-2">
          {iep.goals.map((g, i) => (
            <label className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border p-3 ${g.id === goalId ? 'border-primary ring-2 ring-primary' : 'border-control-border bg-surface'}`} key={g.id}>
              <input checked={g.id === goalId} className="mt-1 h-5 w-5" name="goal" onChange={() => setGoalId(g.id)} type="radio" />
              <span><span className="font-semibold">Goal {i + 1}</span> <span className="text-muted">{g.statement}</span></span>
            </label>
          ))}
        </div>
      </fieldset>

      {rule && (
        <fieldset className="space-y-2">
          <legend className={label}>{t('quicklog.howItWent')}</legend>
          {rule.allowCorrectTotal && (
            <div className="flex gap-2 text-sm" role="group">
              <button aria-pressed={mode === 'ct'} className={`min-h-11 rounded-lg px-3 ${mode === 'ct' ? 'bg-primary text-on-primary' : 'border border-control-border'}`} onClick={() => setMode('ct')} type="button">{t('quicklog.correct')} / total</button>
              <button aria-pressed={mode === 'value'} className={`min-h-11 rounded-lg px-3 ${mode === 'value' ? 'bg-primary text-on-primary' : 'border border-control-border'}`} onClick={() => setMode('value')} type="button">{rule.label}</button>
            </div>
          )}
          {useCorrectTotal ? (
            <div className="flex items-end gap-2">
              <label className="flex-1 text-sm">{t('quicklog.correct')}
                <input className={inputClass} inputMode="numeric" min="0" onChange={set('correct')} type="number" value={form.correct} />
              </label>
              <span className="pb-3 text-muted">{t('quicklog.of')}</span>
              <label className="flex-1 text-sm">Total
                <input className={inputClass} inputMode="numeric" min="1" onChange={set('total')} type="number" value={form.total} />
              </label>
            </div>
          ) : (
            <div className="flex items-end gap-2">
              <label className="flex-1 text-sm">{rule.label}
                <input className={inputClass} inputMode="decimal" max={rule.max} min={rule.min} onChange={set('value')} step={rule.step} type="number" value={form.value} />
              </label>
              {rule.needsOutOf && (
                <label className="flex-1 text-sm">Out of (trials given)
                  <input className={inputClass} inputMode="numeric" max="50" min="1" onChange={set('outOf')} type="number" value={form.outOf} />
                </label>
              )}
            </div>
          )}
          {fieldError('value') || fieldError('correct') || fieldError('out_of')}
        </fieldset>
      )}

      <label className={label}>
        {t('quicklog.response')}
        <input className={inputClass} maxLength={5000} onChange={set('response')} value={form.response} />
      </label>
      <label className={label}>
        {t('quicklog.note')}
        <textarea className={`${inputClass} min-h-16`} maxLength={5000} onChange={set('note')} value={form.note} />
      </label>

      {error && <Alert>{t('quicklog.notSaved')} {error}</Alert>}
      <button className={`${primaryButtonClass} min-h-12 w-full text-lg`} disabled={busy || !form.title.trim() || !goalId} type="submit">
        {busy ? t('common.saving') : t('quicklog.save')}
      </button>
    </form>
  )
}
