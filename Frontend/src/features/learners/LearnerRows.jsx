import { Link } from 'react-router-dom'

import Avatar from '../../shared/components/Avatar'
import Button from '../../shared/components/Button'
import StatusPill from '../../shared/components/StatusPill'
import useT from '../../shared/i18n/useT'
import { GRADE_LABELS } from './constants'
import { journeyChip, STEP_KEYS } from './learnerSteps'
import StatusBadge from './StatusBadge'

const SEGMENT_CLASS = { done: 'bg-primary', current: 'bg-amber', later: 'bg-line' }

const listName = (l) => `${l.last_name}, ${l.first_name}${l.middle_name ? ` ${l.middle_name}` : ''}`
const gradeAndSection = (l) => `${GRADE_LABELS[l.grade_level] ?? l.grade_level} · ${l.section}`

/** Five small bars and the name of the step the learner is on. The words carry the meaning. */
function WhereTheyAre({ journey }) {
  const { t } = useT()
  const current = journey.current ?? 'tracking'
  return (
    <div className="space-y-1.5">
      <span aria-hidden="true" className="flex gap-0.5">
        {journey.steps.map((step) => {
          const look = step.state === 'done' ? 'done' : step.key === journey.current ? 'current' : 'later'
          return <span className={`h-2 w-5 rounded-full ${SEGMENT_CLASS[look]}`} key={step.key} />
        })}
      </span>
      <span className="block whitespace-nowrap text-sm text-body2">
        {t('learners.stepOf', { number: STEP_KEYS.indexOf(current) + 1, step: t(`tracker.step.${current}`) })}
      </span>
    </div>
  )
}

function Status({ learner }) {
  const { t } = useT()
  if (learner.status !== 'active') return <StatusBadge status={learner.status} />
  const { variant, labelKey } = journeyChip(learner.journey)
  return <StatusPill label={t(labelKey)} variant={variant} />
}

/** One button, or the words "Nothing to do". */
function NextStep({ learner, className = '' }) {
  const { t } = useT()
  const action = learner.journey.next_action
  if (!action) return <span className="text-sm text-muted">{t('learners.nothingToDo')}</span>
  return (
    <Button className={`whitespace-nowrap text-sm ${className}`} to={action.to} variant="secondary">
      {t(`learners.next.${action.key}`)}
      <span className="sr-only"> · {learner.full_name}</span>
    </Button>
  )
}

function NameLink({ learner }) {
  const { t } = useT()
  return (
    <Link className="group flex min-h-11 items-center gap-3" to={`/learners/${learner.id}`}>
      <Avatar className="h-9 w-9 text-sm" name={learner.full_name} />
      <span className="min-w-0">
        <span className="block font-semibold text-ink group-hover:underline">{listName(learner)}</span>
        <span className="block whitespace-nowrap text-sm text-muted">{t('learners.code', { code: learner.learner_code })}</span>
      </span>
    </Link>
  )
}

export function LearnersTable({ learners, nextSteps }) {
  const { t } = useT()
  const columns = ['learner', 'grade', 'adviser', 'where', 'status', ...(nextSteps ? ['next'] : [])]
  return (
    <div aria-label={t('nav.learners')} className="relative overflow-x-auto" role="region" tabIndex={0}>
      <table className="w-full min-w-[54rem] text-left text-sm">
        <thead className="text-muted">
          <tr>
            {columns.map((c) => <th className="px-3 py-3 font-semibold first:pl-5 last:pr-5" key={c} scope="col">{t(`learners.col.${c}`)}</th>)}
          </tr>
        </thead>
        <tbody>
          {learners.map((l) => (
            <tr className="border-t border-line-soft align-middle hover:bg-ground [&>td]:px-3 [&>td]:py-2.5 [&>td:first-child]:pl-5 [&>td:last-child]:pr-5" key={l.id}>
              <td className="min-w-52"><NameLink learner={l} /></td>
              <td className="text-body2">{gradeAndSection(l)}</td>
              <td className="text-body2">{l.advisers.join(', ') || <span className="text-muted">{t('learners.noAdviser')}</span>}</td>
              <td><WhereTheyAre journey={l.journey} /></td>
              <td><Status learner={l} /></td>
              {nextSteps && <td><NextStep learner={l} /></td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** The same rows as cards, for phones. */
export function LearnerCards({ learners, nextSteps }) {
  const { t } = useT()
  return (
    <ul className="divide-y divide-line-soft">
      {learners.map((l) => (
        <li className="space-y-3 p-4" key={l.id}>
          <NameLink learner={l} />
          <p className="text-sm text-body2">
            {gradeAndSection(l)} · {l.advisers.join(', ') || t('learners.noAdviser')}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <WhereTheyAre journey={l.journey} />
            <Status learner={l} />
          </div>
          {nextSteps && <NextStep className="w-full" learner={l} />}
        </li>
      ))}
    </ul>
  )
}
