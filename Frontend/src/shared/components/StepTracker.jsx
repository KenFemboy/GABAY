import { Link } from 'react-router-dom'

import useT from '../i18n/useT'
import { primaryButtonClass } from '../forms/styles'
import { STATUS_META, STEP_STATUS } from '../status'

// Narrow (phones, and tablets where the sidebar takes the room): 5 round icons joined by lines, then one line
// that names the step. Wide (672 px or more for the tracker itself): a labelled box per step.
const PHONE_CIRCLE = {
  done: '@max-2xl:border-primary @max-2xl:bg-primary @max-2xl:text-white',
  needs_check: '@max-2xl:border-amber-text',
  in_progress: '@max-2xl:border-info',
}

/**
 * Report -> Findings -> Goals -> IEP -> Tracking (docs/FRONTEND_DESIGN_GUIDE.txt section 5).
 * steps: [{ key, state, detail }], current: key of the next step, linkFor(key) -> path.
 * action: { to, label } of what the signed-in user does next; without it there is no button,
 * because the next step is someone else's (or GABAY is still working).
 * onFollow(to): called when a link of the tracker is pressed.
 */
export default function StepTracker({ steps, current, linkFor, action = null, onFollow }) {
  const { t } = useT()
  const currentStep = steps.find((s) => s.key === current)
  const circle = (step, isCurrent) => [
    'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold @max-2xl:h-8 @max-2xl:w-8 @max-2xl:border-2',
    (STATUS_META[STEP_STATUS[step.state]] ?? STATUS_META.not_started).className,
    PHONE_CIRCLE[step.state] ?? '@max-2xl:border-line-strong @max-2xl:bg-surface',
    isCurrent ? '@max-2xl:ring-2 @max-2xl:ring-primary @max-2xl:ring-offset-2' : '',
  ].join(' ')
  return (
    <nav aria-label={t('tracker.label')} className="@container rounded-xl bg-surface p-4 shadow">
      <ol className="flex items-stretch @2xl:gap-2">
        {steps.map((step, i) => {
          const isCurrent = step.key === current
          return (
            <li className="flex min-w-0 flex-1 items-center @max-2xl:last:flex-none @2xl:gap-2" key={step.key}>
              <Link
                aria-current={isCurrent ? 'step' : undefined}
                className={`flex min-h-11 items-center hover:bg-ground @max-2xl:w-11 @max-2xl:shrink-0 @max-2xl:justify-center @max-2xl:rounded-full @2xl:min-w-0 @2xl:flex-1 @2xl:gap-2 @2xl:rounded-lg @2xl:border @2xl:px-2 @2xl:py-1.5 ${isCurrent ? '@2xl:border-primary @2xl:ring-1 @2xl:ring-primary' : '@2xl:border-line'}`}
                onClick={() => onFollow?.(linkFor(step.key))}
                title={step.detail}
                to={linkFor(step.key)}
              >
                <span aria-hidden="true" className={circle(step, isCurrent)}>
                  {step.state === 'done' && '✓'}
                  {step.state === 'needs_check' && <><span className="@2xl:hidden">!</span><span className="@max-2xl:hidden">{i + 1}</span></>}
                  {step.state !== 'done' && step.state !== 'needs_check' && i + 1}
                </span>
                <span className="min-w-0 @max-2xl:sr-only">
                  <span className="block truncate text-sm font-medium text-ink">
                    {t(`tracker.step.${step.key}`)}
                  </span>
                  <span className="block truncate text-xs text-muted">{t(`tracker.state.${step.state}`)}</span>
                  <span className="sr-only">: {t(`tracker.state.${step.state}`)}</span>
                </span>
              </Link>
              {i < steps.length - 1 && (
                <>
                  <span aria-hidden="true" className={`h-0.5 flex-1 @2xl:hidden ${step.state === 'done' ? 'bg-primary' : 'bg-line'}`} />
                  <span aria-hidden="true" className="text-line @max-2xl:hidden">›</span>
                </>
              )}
            </li>
          )
        })}
      </ol>
      <div className="mt-3 flex flex-col gap-3 @md:flex-row @md:items-center @md:justify-between">
        {currentStep ? (
          <>
            <div>
              <p className="text-ink @2xl:hidden">
                <strong className="font-semibold">{t('tracker.stepOf', { number: steps.indexOf(currentStep) + 1, total: steps.length })} · {t(`tracker.step.${currentStep.key}`)}</strong>
                <span className="text-muted"> · {t(`tracker.state.${currentStep.state}`).toLowerCase()}</span>
              </p>
              <p className="mt-0.5 text-sm text-muted @2xl:mt-0">{currentStep.detail}</p>
            </div>
            {action && (
              <Link className={`${primaryButtonClass} @2xl:text-sm`} onClick={() => onFollow?.(action.to)} to={action.to}>
                {action.label}
              </Link>
            )}
          </>
        ) : (
          <p className="text-sm text-primary">✓ {t('tracker.allDone')}</p>
        )}
      </div>
    </nav>
  )
}
