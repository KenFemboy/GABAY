import { Link } from 'react-router-dom'

import useT from '../../i18n/useT'
import { primaryButtonClass } from '../forms/styles'
import { STATUS_META, STEP_STATUS } from '../status'

/**
 * Report -> Findings -> Goals -> IEP -> Tracking (docs/FRONTEND_DESIGN_GUIDE.txt section 5).
 * steps: [{ key, state, detail }], current: key of the next step, linkFor(key) -> path.
 */
export default function StepTracker({ steps, current, linkFor }) {
  const { t } = useT()
  const currentStep = steps.find((s) => s.key === current)
  return (
    <nav aria-label={t('tracker.label')} className="rounded-xl bg-surface p-4 shadow">
      <ol className="flex items-stretch gap-1 sm:gap-2">
        {steps.map((step, i) => {
          const meta = STATUS_META[STEP_STATUS[step.state]] ?? STATUS_META.not_started
          const isCurrent = step.key === current
          return (
            <li className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2" key={step.key}>
              <Link
                aria-current={isCurrent ? 'step' : undefined}
                className={`flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg border px-2 py-1.5 hover:bg-canvas ${isCurrent ? 'border-primary ring-1 ring-primary' : 'border-line'}`}
                title={step.detail}
                to={linkFor(step.key)}
              >
                <span aria-hidden="true" className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${meta.className}`}>
                  {step.state === 'done' ? '✓' : i + 1}
                </span>
                <span className="min-w-0">
                  <span className={`block truncate text-sm font-medium text-ink ${isCurrent ? '' : 'hidden sm:block'}`}>
                    {t(`tracker.step.${step.key}`)}
                  </span>
                  <span className="hidden truncate text-xs text-muted md:block">{t(`tracker.state.${step.state}`)}</span>
                  <span className="sr-only">: {t(`tracker.state.${step.state}`)}</span>
                </span>
              </Link>
              {i < steps.length - 1 && <span aria-hidden="true" className="hidden text-line sm:inline">›</span>}
            </li>
          )
        })}
      </ol>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {currentStep ? (
          <>
            <p className="text-sm text-muted">{currentStep.detail}</p>
            <Link className={`${primaryButtonClass} text-sm`} to={linkFor(currentStep.key)}>
              {t('tracker.continue', { step: t(`tracker.step.${currentStep.key}`) })}
            </Link>
          </>
        ) : (
          <p className="text-sm text-status-done-fg">✓ {t('tracker.allDone')}</p>
        )}
      </div>
    </nav>
  )
}
