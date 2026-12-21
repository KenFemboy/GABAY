import { FileDown, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'

import { discardEvaluation, downloadEvaluation, finalizeEvaluation, getEvaluation, updateEvaluation } from '../../api/evaluationsApi'
import { getLearner } from '../../api/learnersApi'
import { getGoalProgress } from '../../api/progressApi'
import useAuth from '../../auth/useAuth'
import FocusLayout from '../../layouts/FocusLayout'
import Alert from '../../shared/components/Alert'
import ConfirmDialog from '../../shared/components/ConfirmDialog'
import HistoryPanel from '../../shared/components/HistoryPanel'
import SaveIndicator from '../../shared/components/SaveIndicator'
import StatusPill from '../../shared/components/StatusPill'
import { cardClass, inputClass, primaryButtonClass, quietButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import useAutosave from '../../shared/hooks/useAutosave'
import useMediaQuery from '../../shared/hooks/useMediaQuery'
import useT from '../../shared/i18n/useT'
import { getErrorMessage } from '../../shared/utils/apiError'
import { AI_TEXT, getAiState } from './aiState'
import { EVALUATION_FINALIZER_ROLES, EVALUATION_WRITER_ROLES } from './constants'
import { checklist, startingNarrative } from './evidence'
import EvidenceChips from './EvidenceChips'
import FinalizePanel from './FinalizePanel'
import GoalSection from './GoalSection'

export default function EvaluationEditorPage() {
  const { learnerId, evaluationId } = useParams()
  return <EvaluationEditor evaluationId={evaluationId} key={evaluationId} learnerId={learnerId} />
}

const toPayload = (content) => content && ({
  summary: content.summary ?? '',
  goals: content.goals.map((g) => ({ iep_goal_id: g.iep_goal_id, rating: g.rating, narrative: g.narrative, evidence_ids: g.evidence_ids ?? [] })),
  strengths: (content.strengths ?? []).filter((s) => s.text.trim()),
  recommendations: (content.recommendations ?? []).filter((s) => s.text.trim()),
})

/** Content as the screen shows it: a goal with nothing logged starts with an empty box. */
const toContent = (evaluation) => ({
  ...evaluation.content,
  goals: evaluation.content.goals.map((g, i) => (
    evaluation.status === 'draft' ? { ...g, narrative: startingNarrative(g.narrative, evaluation.evidence_snapshot, i) } : g
  )),
})

function AiMark() {
  const { t } = useT()
  return (
    <p className="inline-flex min-h-7 items-center gap-1.5 rounded-full bg-amber-tint px-3 text-sm font-semibold text-amber-text">
      <Sparkles aria-hidden="true" className="h-4 w-4" /> {t('eval.aiParagraph')}
    </p>
  )
}

function ListEditor({ label, items, readOnly, snapshot, records, ai, onChange }) {
  const { t } = useT()
  return (
    <section className={`${cardClass} space-y-3 p-4 sm:p-5`}>
      <h2 className="text-lg font-semibold text-ink">{label}</h2>
      {items.length === 0 && <p className="text-muted">{t('eval.noneYet')}</p>}
      {items.map((item, i) => (
        <div className="space-y-2" key={i}>
          {/* AI paragraphs always cite records; the ones people add do not. */}
          {ai && item.evidence_ids?.length > 0 && <AiMark />}
          <div className="flex flex-col gap-1 sm:flex-row sm:gap-3">
            <textarea aria-label={`${label} ${i + 1}`} className={`${inputClass} mt-0! field-sizing-content min-h-16!`} disabled={readOnly} maxLength={1500} onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} value={item.text} />
            {!readOnly && <button aria-label={`${t('eval.remove')} ${label} ${i + 1}`} className={`${quietButtonClass} self-start`} onClick={() => onChange(items.filter((_, j) => j !== i))} type="button">{t('eval.remove')}</button>}
          </div>
          <EvidenceChips ids={item.evidence_ids} part={`${label} ${i + 1}`} records={records} snapshot={snapshot} />
        </div>
      ))}
      {!readOnly && items.length < 10 && (
        <button className={secondaryButtonClass} onClick={() => onChange([...items, { text: '', evidence_ids: [] }])} type="button">+ {t('eval.add')}</button>
      )}
    </section>
  )
}

function EvaluationEditor({ learnerId, evaluationId }) {
  const { t, lang } = useT()
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const wide = useMediaQuery('(min-width: 768px)')
  const canWrite = EVALUATION_WRITER_ROLES.includes(user.role)
  const canFinalize = EVALUATION_FINALIZER_ROLES.includes(user.role)
  const [evaluation, setEvaluation] = useState(null)
  const [content, setContent] = useState(null)
  const [learner, setLearner] = useState(null)
  const [progress, setProgress] = useState([])
  const [ai, setAi] = useState(null)
  const [load, setLoad] = useState({ loading: true, error: null })
  const [message, setMessage] = useState(location.state?.message ?? null)
  const [error, setError] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(null) // null | 'finalize' | 'discard'
  const [downloading, setDownloading] = useState(false)
  const fallback = location.state?.fallback ?? (evaluation?.status === 'draft' ? evaluation.generation_error : null)
  const back = `/learners/${learnerId}?tab=evaluations`
  // Stage 16: the draft saves itself a moment after typing stops (no Save button).
  const autosave = useAutosave(toPayload(content), async (payload) => {
    const { data } = await updateEvaluation(evaluation.id, payload)
    setEvaluation(data)
  }, { enabled: Boolean(evaluation && content) && !(evaluation?.read_only || !canWrite) })

  useEffect(() => {
    let active = true
    Promise.all([
      getEvaluation(evaluationId),
      getGoalProgress(learnerId).catch(() => ({ data: { goals: [] } })),
      getLearner(learnerId).catch(() => ({ data: null })),
      getAiState(),
    ])
      .then(([e, p, l, aiState]) => {
        if (!active) return
        setEvaluation(e.data)
        setContent(toContent(e.data))
        setProgress(p.data.goals)
        setLearner(l.data)
        setAi(aiState)
        setLoad({ loading: false, error: null })
      })
      .catch((err) => { if (active) setLoad({ loading: false, error: getErrorMessage(err) }) })
    return () => { active = false }
  }, [evaluationId, learnerId])

  const info = useMemo(() => new Map(progress.map((g) => [g.goal.id, { number: g.goal.number, statement: g.goal.statement }])), [progress])
  const records = useMemo(() => new Map(progress.flatMap((g) => [...g.points ?? [], ...g.other ?? []]).map((r) => [r.id, r])), [progress])

  if (load.loading || load.error) {
    return (
      <FocusLayout backTo={back} title={t('eval.title')}>
        {load.error ? <Alert>{load.error}</Alert> : <p className="text-muted">{t('common.loading')}</p>}
      </FocusLayout>
    )
  }

  const draft = evaluation.status === 'draft'
  const readOnly = evaluation.read_only || !canWrite
  const fromAi = evaluation.source === 'ai'
  const snapshot = evaluation.evidence_snapshot ?? {}
  const name = learner?.first_name ?? t('eval.theLearner')
  const check = checklist(content)
  const numbers = content.goals.map((g, i) => info.get(g.iep_goal_id)?.number ?? i + 1)
  const aiMark = fromAi && draft ? <AiMark /> : null
  const counts = { goals: snapshot.goals, progress: [...snapshot.progress ?? [], ...snapshot.observations ?? []], activities: snapshot.activities, grades: snapshot.grades }
  const madeFrom = new Intl.ListFormat(lang === 'fil' ? 'fil' : 'en', { type: 'conjunction' })
    .format(Object.entries(counts).filter(([, rows]) => rows?.length > 0).map(([key, rows]) => t(`eval.count.${key}`, { count: rows.length })))
  const setGoal = (i, patch) => setContent((c) => ({ ...c, goals: c.goals.map((g, j) => (j === i ? { ...g, ...patch } : g)) }))

  const run = async (fn, okText) => {
    setBusy(true)
    setError(null)
    setFieldErrors({})
    try {
      await fn()
      if (okText) setMessage(okText)
    } catch (err) {
      const details = err?.response?.data?.error?.details ?? []
      setFieldErrors(Object.fromEntries(details.map((d) => [d.field, d.message])))
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const askFinalize = async () => {
    setError(null)
    if (await autosave.flush()) setAsking('finalize')
    else setError(t('eval.notSaved'))
  }
  const finalize = () => {
    setAsking(null)
    run(async () => {
      const { data } = await finalizeEvaluation(evaluation.id)
      setEvaluation(data)
      setContent(data.content)
      window.scrollTo?.({ top: 0 })
    }, t('eval.finalized'))
  }
  const discard = () => {
    setAsking(null)
    run(async () => {
      await discardEvaluation(evaluation.id)
      navigate(back)
    })
  }

  const download = async () => {
    setDownloading(true)
    setError(null)
    try {
      await downloadEvaluation(evaluation.id)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setDownloading(false)
    }
  }

  const saveState = !readOnly && <SaveIndicator {...autosave} onRetry={autosave.flush} />
  const finalizeButton = draft && canFinalize && (
    <div className="flex flex-col items-end gap-0.5">
      <button aria-describedby={check.left > 0 ? 'finalize-reason' : undefined} className={primaryButtonClass} disabled={busy || check.left > 0} onClick={askFinalize} type="button">{t('eval.finalize')}</button>
      {check.left > 0 && <p className="text-sm text-muted" id="finalize-reason">{t('eval.finishFirst')}</p>}
    </div>
  )
  const when = (iso) => new Date(iso).toLocaleString(lang === 'fil' ? 'fil-PH' : 'en-PH', { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <FocusLayout
      actions={!wide && (saveState || finalizeButton) ? <><div className="mr-auto">{saveState}</div>{finalizeButton}</> : null}
      aside={(
        <div className="flex shrink-0 items-center gap-4">
          <StatusPill label={t(draft ? 'eval.statusDraft' : 'eval.statusFinalized')} variant={draft ? 'check' : 'done'} />
          {wide && saveState}
          {wide && finalizeButton}
        </div>
      )}
      backTo={back}
      subtitle={[learner?.full_name, evaluation.school_year].filter(Boolean).join(' · ')}
      title={t('eval.title')}
    >
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-5">
          {fallback && <Alert tone="info">{t('eval.aiFailed', { reason: fallback })}</Alert>}
          {draft && madeFrom && <Alert tone="info">{t(fromAi ? 'eval.startedAi' : 'eval.startedManual', { records: madeFrom })}</Alert>}
          {evaluation.validation_warnings?.length > 0 && draft && (
            <Alert tone="info">{t('eval.reviewNotes', { notes: evaluation.validation_warnings.join(' ') })}</Alert>
          )}
          {!draft && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              {evaluation.finalized_at && (
                <p className="text-muted">{t('eval.finalizedBy', { date: new Date(evaluation.finalized_at).toLocaleDateString(lang === 'fil' ? 'fil-PH' : 'en-PH', { dateStyle: 'long' }), name: evaluation.finalized_by_name })}</p>
              )}
              <button className={`${secondaryButtonClass} gap-2`} disabled={downloading} onClick={download} type="button">
                <FileDown aria-hidden="true" className="h-4 w-4" />
                {t(downloading ? 'eval.downloading' : 'eval.download')}
              </button>
            </div>
          )}
          {message && <Alert tone="success">{message}</Alert>}
          {error && <Alert>{error}</Alert>}

          <section className={`${cardClass} space-y-3 p-4 sm:p-5`}>
            <h2 className="text-lg font-semibold text-ink">{t('eval.summary')}</h2>
            {aiMark}
            <textarea
              aria-describedby={fieldErrors.summary ? 'eval-summary-error' : undefined}
              aria-invalid={fieldErrors.summary ? true : undefined}
              aria-label={t('eval.summary')}
              className={`${inputClass} mt-0! field-sizing-content min-h-32!`}
              disabled={readOnly}
              id="eval-summary"
              maxLength={4000}
              onChange={(e) => setContent((c) => ({ ...c, summary: e.target.value }))}
              placeholder={t('eval.summaryHint', { name })}
              value={content.summary ?? ''}
            />
            {fieldErrors.summary && <p className="text-sm text-danger-text" id="eval-summary-error">{fieldErrors.summary}</p>}
            <EvidenceChips ids={content.summary_evidence_ids} part={t('eval.summary')} records={records} snapshot={snapshot} />
          </section>

          <h2 className="text-lg font-semibold text-ink">{t('eval.goals')}</h2>
          {content.goals.map((g, i) => (
            <GoalSection
              aiMark={aiMark}
              error={fieldErrors[`goals.${i}.narrative`] ?? fieldErrors[`goals.${i}.rating`]}
              goal={g}
              index={i}
              info={info.get(g.iep_goal_id)}
              key={g.iep_goal_id}
              name={name}
              onChange={(patch) => setGoal(i, patch)}
              readOnly={readOnly}
              records={records}
              snapshot={snapshot}
              written={check.done.includes(i)}
            />
          ))}

          <ListEditor ai={fromAi && draft} items={content.strengths ?? []} label={t('eval.strengths')} onChange={(strengths) => setContent((c) => ({ ...c, strengths }))} readOnly={readOnly} records={records} snapshot={snapshot} />
          <ListEditor ai={fromAi && draft} items={content.recommendations ?? []} label={t('eval.recommendations')} onChange={(recommendations) => setContent((c) => ({ ...c, recommendations }))} readOnly={readOnly} records={records} snapshot={snapshot} />
        </div>

        <aside className="space-y-5 lg:sticky lg:top-24">
          {draft && !readOnly && (
            <FinalizePanel busy={busy} canFinalize={canFinalize} check={check} numbers={numbers} onDiscard={() => setAsking('discard')} />
          )}
          {draft && !readOnly && ai && (
            <section aria-labelledby="ai-title" className={`${cardClass} p-5`}>
              <h2 className="text-lg font-semibold text-ink" id="ai-title">{t('eval.aiTitle')}</h2>
              <p className="mt-1 text-body2">{t(fromAi ? 'eval.aiUsed' : AI_TEXT[ai])}</p>
            </section>
          )}
          <HistoryPanel entityId={evaluation.id} entityType="evaluation" title={t('eval.history')} />
          <p className="px-1 text-sm text-muted">
            {fromAi
              ? t('eval.madeByAi', { model: evaluation.model, version: evaluation.prompt_version, when: when(evaluation.created_at), name: evaluation.created_by_name })
              : t('eval.madeByHand', { when: when(evaluation.created_at), name: evaluation.created_by_name })}
          </p>
        </aside>
      </div>

      {asking === 'finalize' && (
        <ConfirmDialog confirmLabel={t('eval.finalize')} onCancel={() => setAsking(null)} onConfirm={finalize} title={t('eval.finalizeTitle')}>
          {t('eval.finalizeConfirm')}
        </ConfirmDialog>
      )}
      {asking === 'discard' && (
        <ConfirmDialog confirmLabel={t('eval.discard')} danger onCancel={() => setAsking(null)} onConfirm={discard} title={t('eval.discardTitle')}>
          {t('eval.discardConfirm')}
        </ConfirmDialog>
      )}
    </FocusLayout>
  )
}
