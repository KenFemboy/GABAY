import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'

import { listGoals, searchGoals } from '../../api/goalsApi'
import { getLearner } from '../../api/learnersApi'
import {
  acceptRecommendation,
  acceptStrongMatches,
  addManualGoal,
  editRecommendation,
  getLatestRecommendations,
  rejectRecommendation,
  removeManualGoal,
  resetRecommendation,
  runMatching,
} from '../../api/matchingApi'
import useAuth from '../../auth/useAuth'
import useConfirm from '../../shared/hooks/useConfirm'
import useT from '../../shared/i18n/useT'
import Alert from '../../shared/components/Alert'
import { inputClass, primaryButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import useToast from '../../shared/toast/useToast'
import { getErrorMessage } from '../../shared/utils/apiError'
import { ASSESSMENT_WRITER_ROLES, DOMAIN_LABELS } from '../assessments/constants'
import { formatTarget, GRADE_BAND_LABELS, METHOD_LABELS, UNIT_LABELS } from '../goals/constants'

const small = `${secondaryButtonClass} px-2 py-1 text-xs`

/** "Strong match" / "Possible match" (Stage 16): no scores are shown to users. */
function MatchChip({ strength }) {
  const { t } = useT()
  if (!strength) return null
  const strong = strength === 'strong'
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-semibold ${strong ? 'bg-primary-tint text-primary' : 'bg-ground text-muted'}`}>
      <span aria-hidden="true">{strong ? '●' : '○'}</span>{t(strong ? 'match.strong' : 'match.possible')}
    </span>
  )
}

function reasonFor(need, rec, t) {
  if (!need) return null
  const parts = [t('match.reasonNeed', { need: need.text.length > 70 ? `${need.text.slice(0, 70)}…` : need.text })]
  if (need.domain && rec.goal_version.domain?.code === need.domain) parts.push(t('match.reasonArea', { area: rec.goal_version.domain.name }))
  if (rec.goal_version.grade_band) parts.push(GRADE_BAND_LABELS[rec.goal_version.grade_band] ?? rec.goal_version.grade_band)
  return parts.join(' · ')
}

const STATUS_STYLE = {
  suggested: 'border-line bg-white',
  accepted: 'border-primary/40 bg-primary-wash',
  rejected: 'border-line bg-ground opacity-70',
}

/** Inline form for learner-specific wording; empty fields fall back to the goal bank version. */
function EditForm({ rec, submitLabel, onSubmit, onCancel }) {
  const v = rec.goal_version
  const [form, setForm] = useState({
    statement: rec.final_statement,
    target: String(rec.final_target_value),
    criterion: rec.final_criterion ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      await onSubmit({
        edited_statement: form.statement.trim() || null,
        edited_target_value: form.target === '' ? null : Number(form.target),
        edited_criterion: form.criterion.trim() || null,
      })
    } catch (err) {
      setError(getErrorMessage(err))
      setBusy(false)
    }
  }

  return (
    <div className="mt-2 space-y-2 rounded-lg border border-primary/30 bg-white p-3">
      <p className="text-xs text-muted">Changes apply to this learner only; the goal bank stays unchanged.</p>
      <label className="sr-only" htmlFor={`st-${rec.id}`}>Goal statement</label>
      <textarea className={`${inputClass} mt-0 min-h-20 text-sm`} id={`st-${rec.id}`} maxLength={2000} onChange={(e) => setForm((f) => ({ ...f, statement: e.target.value }))} value={form.statement} />
      <div className="grid gap-2 sm:grid-cols-[8rem_1fr]">
        <label className="text-xs text-muted">
          Target ({UNIT_LABELS[v.target_unit] ?? v.target_unit})
          <input className={`${inputClass} mt-1 py-1 text-sm`} min="0" onChange={(e) => setForm((f) => ({ ...f, target: e.target.value }))} step="any" type="number" value={form.target} />
        </label>
        <label className="text-xs text-muted">
          Criterion
          <input className={`${inputClass} mt-1 py-1 text-sm`} maxLength={300} onChange={(e) => setForm((f) => ({ ...f, criterion: e.target.value }))} value={form.criterion} />
        </label>
      </div>
      {error && <Alert>{error}</Alert>}
      <div className="flex gap-2">
        <button className={`${primaryButtonClass} px-3 py-1 text-sm`} disabled={busy || form.statement.trim().length < 10} onClick={submit} type="button">{submitLabel}</button>
        <button className={`${secondaryButtonClass} px-3 py-1 text-sm`} onClick={onCancel} type="button">Cancel</button>
      </div>
    </div>
  )
}

function SuggestionCard({ rec, need, canWrite, onChanged }) {
  const { t } = useT()
  const [confirm, confirmDialog] = useConfirm()
  const [mode, setMode] = useState(null) // null | 'edit' | 'reject'
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const v = rec.goal_version
  const edited = rec.edited_statement || rec.edited_target_value != null || rec.edited_criterion != null

  const act = async (fn) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
      setMode(null)
      onChanged()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className={`rounded-lg border p-3 ${STATUS_STYLE[rec.status]}`}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <MatchChip strength={rec.strength} />
        <span className="font-mono font-semibold text-body2">{rec.goal_code}</span>
        <span className="text-muted">{v.skill.name} · {METHOD_LABELS[v.measurement_method]} · {GRADE_BAND_LABELS[v.grade_band]}</span>
        {rec.status === 'accepted' && <span className="rounded-full bg-primary-tint px-2 py-0.5 font-medium text-primary-dark">Accepted{edited ? ' (edited)' : ''}</span>}
        {rec.status === 'rejected' && <span className="rounded-full bg-line px-2 py-0.5 font-medium text-muted">Rejected{rec.reject_reason ? `: ${rec.reject_reason}` : ''}</span>}
      </div>
      <p className={`mt-1 ${rec.status === 'rejected' ? 'text-muted line-through' : 'text-ink'}`}>{rec.final_statement}</p>
      {rec.source === 'matched' && reasonFor(need, rec, t) && (
        <p className="mt-1 text-sm text-muted"><span className="font-medium">{t('match.why')}</span> {reasonFor(need, rec, t)}</p>
      )}
      <p className="text-xs text-muted">
        Target {formatTarget({ target_value: rec.final_target_value, target_unit: v.target_unit })}
        {rec.final_criterion && <> · {rec.final_criterion}</>}
        {rec.decided_by_name && <> · decided by {rec.decided_by_name}</>}
      </p>
      {error && <div className="mt-2"><Alert>{error}</Alert></div>}

      {canWrite && mode === null && (
        <div className="mt-2 flex flex-wrap gap-1">
          {rec.status === 'suggested' && (
            <>
              <button className={`${primaryButtonClass} px-3 py-1 text-sm`} disabled={busy} onClick={() => act(() => acceptRecommendation(rec.id))} type="button">{t('match.accept')}</button>
              <button className={small} disabled={busy} onClick={() => setMode('edit')} type="button">{t('match.change')}</button>
              <button className={small} disabled={busy} onClick={() => setMode('reject')} type="button">{t('match.notThis')}</button>
            </>
          )}
          {rec.status === 'accepted' && (
            <>
              <button className={small} disabled={busy} onClick={() => setMode('edit')} type="button">Edit wording</button>
              {rec.source === 'matched'
                ? <button className={small} disabled={busy} onClick={() => act(() => resetRecommendation(rec.id))} type="button">Undo</button>
                : <button className={small} disabled={busy} onClick={async () => {
                  if (await confirm({ title: t('confirm.removeManual.title'), message: t('confirm.removeManual.body'), confirmLabel: t('common.remove'), danger: true })) act(() => removeManualGoal(rec.id))
                }} type="button">Remove</button>}
            </>
          )}
          {rec.status === 'rejected' && (
            <button className={small} disabled={busy} onClick={() => act(() => resetRecommendation(rec.id))} type="button">Undo</button>
          )}
        </div>
      )}
      {mode === 'edit' && (
        <EditForm
          onCancel={() => setMode(null)}
          onSubmit={(edits) => act(() => (rec.status === 'accepted' ? editRecommendation(rec.id, edits) : acceptRecommendation(rec.id, edits)))}
          rec={rec}
          submitLabel={rec.status === 'accepted' ? 'Save wording' : 'Accept with changes'}
        />
      )}
      {mode === 'reject' && (
        <div className="mt-2 flex flex-wrap gap-2">
          <input aria-label="Reason (optional)" className={`${inputClass} mt-0 flex-1 py-1 text-sm`} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="Reason (optional)" value={reason} />
          <button className={`${secondaryButtonClass} px-3 py-1 text-sm`} disabled={busy} onClick={() => act(() => rejectRecommendation(rec.id, reason))} type="button">{t('match.notThis')}</button>
          <button className="px-2 text-sm text-muted" onClick={() => setMode(null)} type="button">Cancel</button>
        </div>
      )}
      {confirmDialog}
    </li>
  )
}

/** Modal: pick any active goal from the bank (semantic search or text search). */
function GoalPicker({ learnerId, need, onClose, onAdded }) {
  const [query, setQuery] = useState(need?.text ?? '')
  const [mode, setMode] = useState(need ? 'similar' : 'text')
  const [results, setResults] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const search = async (e) => {
    e?.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (mode === 'similar') {
        const { data } = await searchGoals(query, 10)
        setResults(data.items.map((h) => ({ goal: h.goal, score: h.score })))
      } else {
        const { data } = await listGoals({ q: query, limit: 25 })
        setResults(data.items.map((g) => ({ goal: g, score: null })))
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const add = async (goal) => {
    setBusy(true)
    setError(null)
    try {
      await addManualGoal(learnerId, { goal_id: goal.id, finding_id: need?.id ?? null })
      onAdded()
      onClose()
    } catch (err) {
      setError(getErrorMessage(err))
      setBusy(false)
    }
  }

  return (
    <div aria-modal="true" className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/50 p-4" onClick={onClose} role="dialog">
      <div className="my-8 w-full max-w-2xl rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 className="font-semibold text-ink">Add a goal manually</h2>
          <button className={small} onClick={onClose} type="button">Close</button>
        </div>
        <div className="space-y-3 p-5">
          {need && <p className="text-sm text-muted">For need: “{need.text}”</p>}
          <form className="flex flex-wrap gap-2" onSubmit={search}>
            <select aria-label="Search type" className={`${inputClass} mt-0 w-auto`} onChange={(e) => setMode(e.target.value)} value={mode}>
              <option value="similar">Similar meaning</option>
              <option value="text">Text or code</option>
            </select>
            <input aria-label="Search goals" className={`${inputClass} mt-0 flex-1`} onChange={(e) => setQuery(e.target.value)} value={query} />
            <button className={`${primaryButtonClass} px-3 py-1 text-sm`} disabled={busy || query.trim().length < (mode === 'similar' ? 3 : 1)} type="submit">Search</button>
          </form>
          {error && <Alert>{error}</Alert>}
          {results && results.length === 0 && <p className="text-sm text-muted">No active goals found.</p>}
          <ul className="max-h-[60vh] space-y-2 overflow-y-auto">
            {results?.map(({ goal }) => (
              <li className="flex items-start gap-3 rounded-lg border border-line p-3" key={goal.id}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span className="font-mono font-semibold text-body2">{goal.code}</span>
                    {goal.current_version.domain.name} → {goal.current_version.skill.name}
                  </div>
                  <p className="mt-1 text-sm text-ink">{goal.current_version.statement}</p>
                </div>
                <button className={`${primaryButtonClass} px-3 py-1 text-xs`} disabled={busy} onClick={() => add(goal)} type="button">Add</button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}

function RunSettings({ onRun, busy, onCancel }) {
  const [opts, setOpts] = useState({ top_k: 5, min_score: 0.35, same_domain: true, use_grade_band: true })
  return (
    <div className="space-y-3 rounded-lg border border-line bg-white p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm text-body2">
          Suggestions per need
          <select className={`${inputClass} py-1`} onChange={(e) => setOpts((o) => ({ ...o, top_k: Number(e.target.value) }))} value={opts.top_k}>
            {[3, 5, 10].map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </label>
        <label className="text-sm text-body2">
          How close a match must be: <strong>{opts.min_score < 0.3 ? 'loose' : opts.min_score < 0.5 ? 'normal' : 'strict'}</strong>
          <input className="mt-2 w-full" max="0.8" min="0" onChange={(e) => setOpts((o) => ({ ...o, min_score: Number(e.target.value) }))} step="0.05" type="range" value={opts.min_score} />
        </label>
      </div>
      <div className="flex flex-wrap gap-4 text-sm text-body2">
        <label className="flex items-center gap-2"><input checked={opts.same_domain} onChange={(e) => setOpts((o) => ({ ...o, same_domain: e.target.checked }))} type="checkbox" />Only goals in the same area as the need</label>
        <label className="flex items-center gap-2"><input checked={opts.use_grade_band} onChange={(e) => setOpts((o) => ({ ...o, use_grade_band: e.target.checked }))} type="checkbox" />Only goals for the learner's grade band</label>
      </div>
      <div className="flex gap-2">
        <button className={primaryButtonClass} disabled={busy} onClick={() => onRun(opts)} type="button">{busy ? 'Finding goals…' : 'Find goals'}</button>
        <button className={secondaryButtonClass} onClick={onCancel} type="button">Cancel</button>
      </div>
    </div>
  )
}

export default function GoalRecommendationsPage() {
  const { learnerId } = useParams()
  return <Recommendations key={learnerId} learnerId={learnerId} />
}

function Recommendations({ learnerId }) {
  const { user } = useAuth()
  const { t } = useT()
  const toast = useToast()
  const [confirm, confirmDialog] = useConfirm()
  const location = useLocation()
  const canWrite = ASSESSMENT_WRITER_ROLES.includes(user.role)

  const [learner, setLearner] = useState(null)
  const [view, setView] = useState(null)
  const [load, setLoad] = useState({ loading: true, error: null })
  const [showSettings, setShowSettings] = useState(false)
  const [running, setRunning] = useState(false)
  const [message, setMessage] = useState(location.state?.message ?? null)
  const [error, setError] = useState(null)
  const [picker, setPicker] = useState(null) // null | { need } (need may be null)

  useEffect(() => {
    let active = true
    Promise.all([getLearner(learnerId), getLatestRecommendations(learnerId)])
      .then(([l, r]) => {
        if (!active) return
        setLearner(l.data)
        setView(r.data)
        setLoad({ loading: false, error: null })
      })
      .catch((err) => { if (active) setLoad({ loading: false, error: getErrorMessage(err) }) })
    return () => { active = false }
  }, [learnerId])

  const reload = useCallback(() => {
    getLatestRecommendations(learnerId).then(({ data }) => setView(data)).catch((err) => setError(getErrorMessage(err)))
  }, [learnerId])

  const handleRun = async (options) => {
    setRunning(true)
    setError(null)
    setMessage(null)
    try {
      await runMatching(learnerId, options ?? {})
      setShowSettings(false)
      setMessage(t('match.found'))
      reload()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setRunning(false)
    }
  }

  if (load.loading) return <p className="text-muted">Loading…</p>
  if (load.error) return <Alert>{load.error}</Alert>

  const run = view.run
  const strongCount = (run?.needs ?? []).flatMap((n) => n.suggestions).filter((s) => s.strength === 'strong' && s.status === 'suggested').length
  const handleAcceptStrong = async () => {
    if (!(await confirm({ title: t('match.acceptAllTitle', { count: strongCount }), message: t('match.acceptAllConfirm', { count: strongCount }), confirmLabel: t('match.acceptAllOk') }))) return
    setError(null)
    try {
      const { data } = await acceptStrongMatches(run.id)
      reload()
      toast.show({
        message: t('match.acceptedAll', { count: data.accepted_ids.length }),
        actionLabel: t('common.undo'),
        onAction: async () => {
          await Promise.all(data.accepted_ids.map((id) => resetRecommendation(id)))
          reload()
        },
      })
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }
  const needsByDomain = {}
  for (const need of run?.needs ?? []) {
    ;(needsByDomain[need.domain ?? 'other'] ??= []).push(need)
  }
  const manualFor = (needId) => view.manual.filter((m) => m.finding_id === needId)
  const unlinkedManual = view.manual.filter((m) => m.finding_id == null)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link className="text-sm text-primary hover:underline" to={`/learners/${learnerId}`}>← Back to {learner.full_name}</Link>
          <h1 className="mt-1 text-2xl font-semibold text-ink">{t('match.title')}</h1>
          <p className="text-sm text-muted">{t('match.intro', { count: view.approved_need_count })}</p>
        </div>
        {canWrite && !showSettings && (
          <div className="flex gap-2">
            <button className={secondaryButtonClass} onClick={() => setPicker({ need: null })} type="button">{t('match.addOwn')}</button>
            <button className={secondaryButtonClass} disabled={view.approved_need_count === 0} onClick={() => setShowSettings(true)} type="button">{t('match.moreOptions')}</button>
            <button className={primaryButtonClass} disabled={view.approved_need_count === 0 || running} onClick={() => handleRun()} type="button">
              {running ? t('match.finding') : run ? t('match.findAgain') : t('match.find')}
            </button>
          </div>
        )}
      </div>

      {showSettings && <RunSettings busy={running} onCancel={() => setShowSettings(false)} onRun={handleRun} />}
      {message && <Alert tone="success">{message}</Alert>}
      {error && <Alert>{error}</Alert>}
      {view.approved_need_count === 0 && (
        <Alert tone="info">{t('match.noNeeds')}</Alert>
      )}

      {run && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface px-4 py-3 shadow">
          <p className="text-sm text-muted">{t('match.lastFound', { date: new Date(run.created_at).toLocaleString(), name: run.created_by_name })}</p>
          {canWrite && strongCount > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-medium text-ink">{t('match.strongCount', { count: strongCount })}</span>
              <button className={primaryButtonClass} onClick={handleAcceptStrong} type="button">{t('match.acceptAll')}</button>
            </div>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          {!run && view.approved_need_count > 0 && <p className="py-10 text-center text-muted">{t('match.notYet')}</p>}
          {Object.entries(needsByDomain).map(([domain, needs]) => (
            <section className="space-y-4" key={domain}>
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{DOMAIN_LABELS[domain] ?? domain}</h2>
              {needs.map((need) => (
                <div className="space-y-2 rounded-xl border border-line bg-ground/60 p-4" key={need.id}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-medium text-ink">{t('match.need')} “{need.text}”</p>
                    <Link className="text-sm text-primary hover:underline" to={`/learners/${learnerId}/assessments/${need.assessment_id}/check`}>{t('match.seeReport')}</Link>
                  </div>
                  {need.suggestions.length === 0 && (
                    <p className="text-sm text-muted">{t('match.noneForNeed')}</p>
                  )}
                  <ul className="space-y-2">
                    {need.suggestions.map((rec) => <SuggestionCard canWrite={canWrite} key={rec.id} need={need} onChanged={reload} rec={rec} />)}
                    {manualFor(need.id).map((rec) => <SuggestionCard canWrite={canWrite} key={rec.id} need={need} onChanged={reload} rec={rec} />)}
                  </ul>
                  {canWrite && (
                    <button className="min-h-11 text-sm font-medium text-primary hover:underline" onClick={() => setPicker({ need })} type="button">+ {t('match.addOwn')}</button>
                  )}
                </div>
              ))}
            </section>
          ))}
          {unlinkedManual.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Added manually (no linked need)</h2>
              <ul className="space-y-2">
                {unlinkedManual.map((rec) => <SuggestionCard canWrite={canWrite} key={rec.id} onChanged={reload} rec={rec} />)}
              </ul>
            </section>
          )}
        </div>

        <aside className="h-fit space-y-3 rounded-xl border border-primary/30 bg-white p-4 lg:sticky lg:top-4">
          <h2 className="font-semibold text-ink">{t('match.selected', { count: view.selected.length })}</h2>
          {view.selected.length === 0 && <p className="text-sm text-muted">{t('match.selectedEmpty')}</p>}
          {view.selected.length > 0 && <Link className={`${primaryButtonClass} w-full text-sm`} to={`/learners/${learnerId}?tab=iep`}>{t('match.nextIep')}</Link>}
          <ol className="space-y-3">
            {view.selected.map((rec) => (
              <li className="border-l-2 border-primary pl-3 text-sm" key={rec.id}>
                <div className="text-xs text-muted">
                  <span className="font-mono font-semibold text-body2">{rec.goal_code}</span> · {rec.goal_version.domain.name}
                  {rec.source === 'manual' ? ` · ${t('match.addedByHand')}` : ''}
                </div>
                <p className="text-ink">{rec.final_statement}</p>
              </li>
            ))}
          </ol>
        </aside>
      </div>

      {picker && <GoalPicker learnerId={learnerId} need={picker.need} onAdded={() => { setMessage('Goal added.'); reload() }} onClose={() => setPicker(null)} />}
      {confirmDialog}
    </div>
  )
}
