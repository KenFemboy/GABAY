import { BookmarkPlus, Check, LayoutList, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'

import { getActiveIep, listEntries, suggestPreview } from '../../api/ilawApi'
import { getLearner } from '../../api/learnersApi'
import { createTemplate } from '../../api/templatesApi'
import useAuth from '../../auth/useAuth'
import FocusLayout from '../../layouts/FocusLayout'
import Alert from '../../shared/components/Alert'
import Avatar from '../../shared/components/Avatar'
import StatusPill from '../../shared/components/StatusPill'
import { cardClass, inputClass, primaryButtonClass, quietButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import useLocalDraft from '../../shared/hooks/useLocalDraft'
import useT from '../../shared/i18n/useT'
import useToast from '../../shared/toast/useToast'
import { getErrorMessage, getFieldErrors } from '../../shared/utils/apiError'
import { draftKey } from './drafts'
import GoalMeasure from './GoalMeasure'
import { checkMeasure, emptyMeasure, measurePayload } from './measure'
import saveLog from './saveLog'
import { matchTemplate, skillsOf } from './templates'
import TemplatesPanel from './TemplatesPanel'

const todayIso = () => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
const clampDate = (iso, start, end) => (end && iso > end ? end : start && iso < start ? start : iso)
const NOT_STARTED = { entryId: null, attempt: null, done: [] }
const isEmpty = (d) => !d.saving.entryId && ![d.title, d.description, d.response, d.note].some((v) => v.trim())
const SUGGEST_AFTER_MS = 700
const RANK = { strong: 0, possible: 1 }

/**
 * Step 5 "Log the week" (guide §7.5): one phone-friendly form that saves one activity (ILAW),
 * links it to every ticked goal and records the progress of each.
 */
export default function QuickLogPage() {
  const { learnerId } = useParams()
  return <QuickLog key={learnerId} learnerId={learnerId} />
}

function QuickLog({ learnerId }) {
  const { t } = useT()
  const [load, setLoad] = useState({ loading: true, error: null })

  useEffect(() => {
    let active = true
    Promise.all([getLearner(learnerId), getActiveIep(learnerId), listEntries(learnerId, { limit: 30 }).catch(() => ({ data: { items: [] } }))])
      .then(([learner, iep, entries]) => {
        if (active) setLoad({ loading: false, error: null, learner: learner.data, iep: iep.data.iep, entries: entries.data.items })
      })
      .catch((err) => { if (active) setLoad({ loading: false, error: getErrorMessage(err) }) })
    return () => { active = false }
  }, [learnerId])

  const back = `/learners/${learnerId}?tab=progress`
  if (load.iep) return <LogForm back={back} entries={load.entries} iep={load.iep} learner={load.learner} learnerId={learnerId} />
  return (
    <FocusLayout backTo={back} title={t('quicklog.title')}>
      <div className="mx-auto max-w-xl space-y-4">
        {load.loading && <p className="text-muted">{t('common.loading')}</p>}
        {load.error && <Alert>{load.error}</Alert>}
        {!load.loading && !load.error && <Alert tone="info">{t('quicklog.noIep')}</Alert>}
      </div>
    </FocusLayout>
  )
}

function LogForm({ learner, learnerId, iep, entries, back }) {
  const { t, lang } = useT()
  const { user } = useAuth()
  const toast = useToast()
  const [params] = useSearchParams()
  const goalIds = iep.goals.map((g) => g.id)
  const asked = goalIds.filter((id) => String(id) === params.get('goal'))
  const fresh = (picked = []) => ({
    title: '', description: '', response: '', note: '', date: clampDate(todayIso(), iep.start_date, iep.end_date),
    picked, measures: {}, saving: NOT_STARTED,
  })
  const { value: log, update, reset, restored, stored } = useLocalDraft(draftKey(user.id, learnerId), {
    isEmpty,
    // Goals can change between visits (an amended IEP), so keep only the ones that still exist.
    prepare: (draft) => (draft
      ? { ...fresh(), ...draft, saving: { ...NOT_STARTED, ...draft.saving }, picked: [...new Set([...draft.picked.filter((id) => goalIds.includes(id)), ...asked])] }
      : fresh(asked)),
  })
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState({})
  const [failed, setFailed] = useState(null)
  const [saved, setSaved] = useState(null)
  const [strengths, setStrengths] = useState({})
  const [order, setOrder] = useState(() => [...asked, ...goalIds.filter((id) => !asked.includes(id))])
  const [choosing, setChoosing] = useState(false)
  const [keeping, setKeeping] = useState({ busy: false, error: null })
  const picking = useRef(log.picked)
  useEffect(() => { picking.current = log.picked })

  // Suggestions follow what is being typed. They only add labels; a person ticks the goals.
  const title = log.title.trim(), description = log.description.trim()
  useEffect(() => {
    if (title.length + description.length < 8) return undefined
    let active = true
    const timer = setTimeout(() => {
      suggestPreview(learnerId, { title, description: description || title })
        .then(({ data }) => {
          if (!active) return
          const found = Object.fromEntries(data.goals.map((g) => [g.iep_goal_id, g.strength]))
          setStrengths(found)
          // Never move the list under a finger: reorder only while nothing is ticked.
          if (!picking.current.length) setOrder((ids) => [...ids].sort((a, b) => (RANK[found[a]] ?? 2) - (RANK[found[b]] ?? 2) || goalIds.indexOf(a) - goalIds.indexOf(b)))
        })
        .catch(() => {}) // only a convenience: every goal can still be ticked by hand
    }, SUGGEST_AFTER_MS)
    return () => { active = false; clearTimeout(timer) }
    // goalIds comes from the loaded IEP and does not change while the form is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learnerId, title, description])

  const byId = Object.fromEntries(iep.goals.map((g) => [g.id, g]))
  const goalName = (id) => t('quicklog.goalN', { number: goalIds.indexOf(id) + 1 })
  const measureOf = (id) => log.measures[id] ?? emptyMeasure(byId[id])
  const ticked = goalIds.filter((id) => log.picked.includes(id))
  const { done, entryId } = log.saving
  const recent = [...new Set(entries.map((e) => e.title))].slice(0, 5)
  const last = entries[0]

  const set = (key) => (e) => update({ [key]: e.target.value })
  const toggle = (id) => update((d) => ({ ...d, picked: d.picked.includes(id) ? d.picked.filter((x) => x !== id) : [...d.picked, id] }))
  const copyLast = () => {
    const before = log
    const goals = last.alignments.filter((a) => a.status === 'confirmed' && goalIds.includes(a.iep_goal_id)).map((a) => a.iep_goal_id)
    update({ title: last.title, description: last.description, picked: [...new Set([...done, ...goals])] })
    toast.show({ message: t('quicklog.copied', { title: last.title }), actionLabel: t('common.undo'), onAction: () => update(before) })
  }
  const fillFromTemplate = (template) => {
    const before = log
    const { goalIds: goals, skipped } = matchTemplate(template, iep.goals)
    update({ title: template.title, description: template.description, picked: [...new Set([...done, ...goals])] })
    setChoosing(false)
    const message = [t('quicklog.tpl.used', { title: template.title }), skipped > 0 && t('quicklog.tpl.skipped', { count: skipped })]
    toast.show({ message: message.filter(Boolean).join(' '), actionLabel: t('common.undo'), onAction: () => update(before) })
  }
  const keepAsTemplate = async () => {
    setKeeping({ busy: true, error: null })
    try {
      const { data } = await createTemplate({ title: log.title.trim(), description: log.description.trim(), skills: skillsOf(ticked.map((id) => byId[id])) })
      setKeeping({ busy: false, error: null })
      toast.show({ message: t('quicklog.tpl.saved', { title: data.title }) })
    } catch (err) {
      setKeeping({ busy: false, error: getErrorMessage(err) })
    }
  }

  const focusOn = (id) => requestAnimationFrame(() => document.getElementById(id)?.focus())

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    const found = {}
    if (!title) found.title = t('quicklog.err.title')
    if (!ticked.length) found.goals = t('quicklog.err.goals')
    for (const id of ticked) {
      const problem = done.includes(id) ? null : checkMeasure(byId[id], measureOf(id))
      if (problem) found[id] = { field: problem.field, text: t(problem.key, problem.vars) }
    }
    setErrors(found)
    setFailed(null)
    if (Object.keys(found).length) {
      const first = ticked.find((id) => found[id])
      focusOn(found.title ? 'ql-title' : found.goals ? `ql-goal-${order[0]}` : `ql-${first}-${found[first].field}`)
      return
    }
    setBusy(true)
    try {
      await saveLog(learnerId, {
        entry: { activity_date: log.date, title, description: description || title, learner_response: log.response.trim() || null },
        note: log.note.trim(),
        goals: ticked.map((id) => ({ id, measured: measurePayload(byId[id], measureOf(id)) })),
      }, log.saving, (saving) => update({ saving }))
      setSaved(ticked.map(goalName).join(', '))
      setStrengths({})
      reset(fresh())
    } catch (err) {
      const fields = getFieldErrors(err)
      setFailed(getErrorMessage(err))
      // Only a refused value is the goal's problem; a lost connection is not.
      setErrors(err.goalId
        ? (err.response ? { [err.goalId]: { field: 'value', text: Object.values(fields)[0] ?? getErrorMessage(err) } } : {})
        : { title: fields.title, date: fields.activity_date, description: fields.description })
    } finally {
      setBusy(false)
    }
  }

  if (saved) {
    return (
      <FocusLayout backTo={back} subtitle={learner.full_name} title={t('quicklog.title')}>
        <div className="mx-auto max-w-xl space-y-4">
          <p className="flex items-center gap-2 rounded-card bg-primary-tint p-4 font-semibold text-primary-dark" role="status">
            <Check aria-hidden="true" className="h-5 w-5 shrink-0" /> {t('quicklog.saved', { goal: saved })}
          </p>
          <div className="flex flex-col gap-2">
            <button className={`${primaryButtonClass} w-full`} onClick={() => setSaved(null)} type="button">{t('quicklog.another')}</button>
            <Link className={`${secondaryButtonClass} w-full`} to={back}>{t('review.back')}</Link>
          </div>
        </div>
      </FocusLayout>
    )
  }

  const label = 'block text-base font-semibold text-ink'
  const startButton = 'inline-flex min-h-11 items-center gap-1.5 rounded-control border border-primary bg-surface px-3 text-sm font-semibold text-primary hover:bg-primary-wash'
  const invalid = (key, id) => (errors[key] ? { 'aria-describedby': id, 'aria-invalid': true } : {})
  const problem = (key, id) => errors[key] && <p className="mt-1 text-sm text-danger-text" id={id}>{errors[key]}</p>
  const day = new Date(`${log.date}T00:00:00`)
  return (
    <FocusLayout
      actions={(
        <div className="mx-auto w-full max-w-xl space-y-2">
          {failed && (
            <Alert>
              <strong>{t('quicklog.notSaved')}</strong> {failed}
              {done.length > 0 && <> {t('quicklog.partSaved', { goals: done.map(goalName).join(', ') })}</>}
            </Alert>
          )}
          <button className={`${primaryButtonClass} min-h-13! w-full text-lg`} disabled={busy} form="quicklog" type="submit">
            {busy ? t('common.saving') : t('quicklog.save')}
          </button>
          <p className="text-center text-sm text-muted">{t('quicklog.offline')}</p>
        </div>
      )}
      aside={<p aria-live="polite" className="shrink-0 text-sm text-primary">{stored && <>✓ {t('quicklog.draftKept')}</>}</p>}
      backTo={back}
      title={t('quicklog.title')}
    >
      <form className="mx-auto max-w-xl space-y-5 pb-6" id="quicklog" noValidate onSubmit={submit}>
        <div className={`${cardClass} flex items-center gap-3 p-3`}>
          <Avatar name={learner.full_name} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-ink">{learner.full_name}</p>
            <p className="text-sm text-muted">
              {Number.isNaN(day.getTime()) ? '' : day.toLocaleDateString(lang === 'fil' ? 'fil-PH' : 'en-PH', { weekday: 'long', month: 'long', day: 'numeric' })}
              {log.date === todayIso() && ` (${t('quicklog.today')})`}
            </p>
          </div>
          <Link aria-label={t('quicklog.changeLearner')} className={secondaryButtonClass} to="/learners">{t('quicklog.change')}</Link>
        </div>

        {restored && (
          <Alert tone="info">
            {entryId ? t('quicklog.restoredPart') : t('quicklog.restored')}{' '}
            {!entryId && <button className="min-h-11 font-semibold underline" onClick={() => reset(fresh(asked))} type="button">{t('quicklog.startOver')}</button>}
          </Alert>
        )}

        <div>
          <label className={label} htmlFor="ql-date">{t('quicklog.date')}</label>
          <input className={inputClass} disabled={busy || done.length > 0} id="ql-date" max={clampDate(todayIso(), null, iep.end_date)} min={iep.start_date ?? undefined} onChange={set('date')} type="date" value={log.date} {...invalid('date', 'ql-date-error')} />
          {problem('date', 'ql-date-error')}
        </div>

        <div>
          <label className={label} htmlFor="ql-title">{t('quicklog.what')}</label>
          <div aria-label={t('quicklog.recent')} className="mt-2 flex flex-wrap gap-2" role="group">
            {last && (
              <button className={startButton} disabled={busy} onClick={copyLast} type="button">
                <RotateCcw aria-hidden="true" className="h-4 w-4" /> {t('quicklog.sameAsLast')}
              </button>
            )}
            <button className={startButton} disabled={busy} onClick={() => setChoosing(true)} type="button">
              <LayoutList aria-hidden="true" className="h-4 w-4" /> {t('quicklog.tpl.use')}
            </button>
            {recent.map((r) => (
              <button className="min-h-11 rounded-full border border-line-strong bg-surface px-3 text-left text-sm hover:bg-ground" disabled={busy} key={r} onClick={() => update({ title: r })} type="button">{r}</button>
            ))}
          </div>
          <input className={`${inputClass} mt-2!`} disabled={busy} id="ql-title" maxLength={150} onChange={set('title')} value={log.title} {...invalid('title', 'ql-title-error')} />
          {problem('title', 'ql-title-error')}
        </div>

        <div>
          <label className={label} htmlFor="ql-description">{t('quicklog.describe')}</label>
          <textarea className={`${inputClass} min-h-24!`} disabled={busy} id="ql-description" maxLength={5000} onChange={set('description')} value={log.description} {...invalid('description', 'ql-description-error')} />
          {problem('description', 'ql-description-error')}
          <button aria-describedby="ql-keep-hint" className={`${quietButtonClass} mt-1 gap-1.5`} disabled={busy || keeping.busy || !log.title.trim()} onClick={keepAsTemplate} type="button">
            <BookmarkPlus aria-hidden="true" className="h-4 w-4" /> {t('quicklog.tpl.keep')}
          </button>
          <p className="text-sm text-muted" id="ql-keep-hint">{t('quicklog.tpl.keepHint')}</p>
          <div aria-live="polite">{keeping.error && <p className="mt-1 text-sm text-danger-text">{keeping.error}</p>}</div>
        </div>

        <fieldset aria-describedby={errors.goals ? 'ql-goals-error' : 'ql-goals-hint'}>
          <legend className={label}>{t('quicklog.goals')}</legend>
          <p className="mt-0.5 text-sm text-muted" id="ql-goals-hint">{t('quicklog.goalsHint')}</p>
          <div className="mt-2 space-y-2">
            {order.map((id) => {
              const on = log.picked.includes(id)
              return (
                <label className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-card border-2 p-3 ${on ? 'border-primary bg-primary-wash' : 'border-line bg-surface'}`} key={id}>
                  <input checked={on} className="mt-0.5 h-6 w-6 shrink-0 accent-primary" disabled={busy || done.includes(id)} id={`ql-goal-${id}`} onChange={() => toggle(id)} type="checkbox" />
                  <span className="min-w-0 space-y-1">
                    {strengths[id] && <StatusPill variant={strengths[id]} />}
                    <span className="block text-base text-body2"><span className="font-semibold text-ink">{goalName(id)}</span> · {byId[id].statement}</span>
                    {done.includes(id) && <span className="block text-sm font-semibold text-primary">✓ {t('quicklog.goalSaved')}</span>}
                  </span>
                </label>
              )
            })}
          </div>
          {problem('goals', 'ql-goals-error')}
        </fieldset>

        {ticked.length > 0 && (
          <section aria-labelledby="ql-how" className={`${cardClass} space-y-4 p-4`}>
            <h2 className="text-lg font-semibold text-ink" id="ql-how">{t('quicklog.howItWent')}</h2>
            {ticked.map((id) => (
              <GoalMeasure disabled={busy || done.includes(id)} error={errors[id]} goal={byId[id]} key={id} name={goalName(id)}
                onChange={(m) => update((d) => ({ ...d, measures: { ...d.measures, [id]: m } }))} value={measureOf(id)} />
            ))}
          </section>
        )}

        <div>
          <label className={label} htmlFor="ql-response">{t('quicklog.response')}</label>
          <input className={inputClass} disabled={busy} id="ql-response" maxLength={5000} onChange={set('response')} value={log.response} />
        </div>
        <div>
          <label className={label} htmlFor="ql-note">{t('quicklog.note')}</label>
          <textarea className={`${inputClass} min-h-16!`} disabled={busy} id="ql-note" maxLength={5000} onChange={set('note')} value={log.note} />
        </div>
      </form>
      {choosing && <TemplatesPanel onClose={() => setChoosing(false)} onUse={fillFromTemplate} />}
    </FocusLayout>
  )
}
