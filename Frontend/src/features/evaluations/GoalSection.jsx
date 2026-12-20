import StatusPill from '../../shared/components/StatusPill'
import { cardClass, inputClass } from '../../shared/forms/styles'
import useT from '../../shared/i18n/useT'
import { DOMAIN_LABELS } from '../assessments/constants'
import { formatMeasure } from '../progress/constants'
import { StatusBadge } from '../progress/ProgressTab'
import ProgressTile from '../progress/ProgressTile'
import { RATINGS } from './constants'
import { goalEvidence, goalFacts, nothingLogged } from './evidence'
import EvidenceChips from './EvidenceChips'

/** One goal of the evaluation: its numbers, a rating, the narrative and the records behind it. */
export default function GoalSection({ goal, index, info, snapshot, records, name, readOnly, written, aiMark, error, onChange }) {
  const { t } = useT()
  const facts = goalFacts(snapshot, index)
  const number = info?.number ?? index + 1
  const area = facts?.domain && (DOMAIN_LABELS[facts.domain] ?? facts.domain)
  const empty = nothingLogged(snapshot, index)
  const ratingId = `rating-${index}`
  const hintId = `narrative-${index}-hint`
  return (
    <section aria-labelledby={`goal-${index}`} className={`${cardClass} space-y-3 p-4 sm:p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-muted" id={`goal-${index}`}>{area ? t('eval.goalHeading', { number, area }) : t('eval.goalNumber', { number })}</h3>
        {!readOnly && <StatusPill label={t(written ? 'eval.written' : 'eval.needsWords')} variant={written ? 'done' : 'check'} />}
      </div>
      <p className="font-medium text-ink">{info?.statement ?? facts?.statement}</p>
      {facts && (
        <dl className="flex max-w-md gap-2.5">
          <ProgressTile label={t('progress.started')} value={formatMeasure(facts.baseline_value ?? facts.first_point?.value, facts.unit)} />
          <ProgressTile label={t('eval.ended')} main value={formatMeasure(facts.last_point?.value, facts.unit)} />
          <ProgressTile label={t('progress.target')} value={formatMeasure(facts.target_value, facts.unit)} />
        </dl>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label className="text-sm font-medium text-body2" htmlFor={ratingId}>{t('eval.rating')}</label>
        <select aria-label={t('eval.ratingOf', { number })} className={`${inputClass} mt-0! w-auto!`} disabled={readOnly} id={ratingId} onChange={(e) => onChange({ rating: e.target.value })} value={goal.rating}>
          {RATINGS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        {facts?.computed_status && <span className="text-sm text-muted">{t('eval.fromNumbers')} <StatusBadge status={facts.computed_status} /></span>}
      </div>
      {empty && !readOnly && (
        <p className="rounded-control border border-amber-border bg-amber-wash px-3 py-2 text-amber-text" id={hintId}>{t('eval.nothingLogged')}</p>
      )}
      {aiMark}
      <textarea
        aria-describedby={[empty || goal.narrative.includes('[Describe') ? hintId : null, error ? `narrative-${index}-error` : null].filter(Boolean).join(' ') || undefined}
        aria-invalid={error ? true : undefined}
        aria-label={t('eval.narrativeOf', { number })}
        className={`${inputClass} mt-0! field-sizing-content min-h-28!`}
        disabled={readOnly}
        id={`narrative-${index}`}
        maxLength={3000}
        onChange={(e) => onChange({ narrative: e.target.value })}
        placeholder={t('eval.narrativeHint', { name })}
        value={goal.narrative}
      />
      {!empty && !readOnly && goal.narrative.includes('[Describe') && <p className="text-sm text-muted" id={hintId}>{t('eval.replaceMarker')}</p>}
      {error && <p className="text-sm text-danger-text" id={`narrative-${index}-error`}>{error}</p>}
      <EvidenceChips ids={goalEvidence(snapshot, index, goal.evidence_ids)} part={t('eval.goalNumber', { number })} records={records} snapshot={snapshot} />
    </section>
  )
}
