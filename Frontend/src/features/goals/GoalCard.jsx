import { MATCH_THRESHOLDS } from '../../shared/config'
import StatusPill from '../../shared/components/StatusPill'
import { cardClass, primaryButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import useT from '../../shared/i18n/useT'
import { GRADE_BAND_LABELS, METHOD_LABELS } from './constants'

/** Active = ready to suggest, draft = waiting for review, archived = no longer suggested. Icon and word, never colour alone. */
const PILL = { active: 'done', draft: 'check', archived: 'not_started' }
export function GoalStatusPill({ status }) {
  const { t } = useT()
  return <StatusPill label={t(`goals.status.${status}`)} variant={PILL[status]} />
}

/**
 * One goal in the bank: where it belongs, the goal itself, and how it is used. A goal waiting for
 * review says who wrote it; Activate shows only to a Coordinator allowed to activate it.
 */
export default function GoalCard({ goal, canManage, onEdit, onOpen, onActivate, activating = false, score }) {
  const { t } = useT()
  const v = goal.current_version
  const grade = v.grade_band === 'any' ? t('goals.anyGrade') : t('goals.grades', { band: GRADE_BAND_LABELS[v.grade_band] })
  // Only IEPs count: an accepted suggestion is not a goal in use yet.
  const used = v.used_in_ieps > 0 ? t('goals.used', { count: v.used_in_ieps }) : t('goals.notUsed')
  return (
    <li className={`${cardClass} p-4 sm:p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-muted">{v.domain.name} · {v.skill.name}</p>
        <span className="flex flex-wrap gap-2">
          {score != null && score >= MATCH_THRESHOLDS.verySimilarGoal && <StatusPill label={t('goals.verySimilar')} variant="check" />}
          <GoalStatusPill status={goal.status} />
        </span>
      </div>
      <p className="mt-2 text-ink">{v.statement}</p>
      {goal.status === 'draft' && (
        <p className="mt-1 text-sm text-body2">
          {t('goals.writtenBy', { name: goal.created_by_name })}
          {canManage && !goal.can_activate && <span className="text-muted"> · {t('goals.otherActivates')}</span>}
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="min-w-0 flex-[1_1_14rem] text-sm text-muted">
          {t('goals.measuredByLine', { method: METHOD_LABELS[v.measurement_method] })} · {grade} · {used} · {goal.code}
        </p>
        <span className="flex gap-2">
          <button aria-label={t('goals.detailsOf', { code: goal.code })} className={`${secondaryButtonClass} text-sm`} onClick={() => onOpen(goal.id)} type="button">{t('goals.details')}</button>
          {canManage && goal.status !== 'archived' && (
            <button aria-label={t('goals.editOf', { code: goal.code })} className={`${secondaryButtonClass} text-sm`} onClick={() => onEdit(goal.id)} type="button">{t('goals.edit')}</button>
          )}
          {goal.status === 'draft' && goal.can_activate && onActivate && (
            <button aria-label={t('goals.activateOf', { code: goal.code })} className={`${primaryButtonClass} text-sm`} disabled={activating} onClick={() => onActivate(goal)} type="button">{t('goals.activate')}</button>
          )}
        </span>
      </div>
    </li>
  )
}
