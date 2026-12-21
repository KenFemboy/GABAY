import { Link } from 'react-router-dom'

import Card from '../../shared/components/Card'
import useT from '../../shared/i18n/useT'

const SOON_DAYS = 7

/** "2026-01-15" as a local date (no time zone shift). */
function localDate(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function daysFromToday(day) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((day - today) / 86_400_000)
}

/** "Where your learners are": how many active learners are at each of the 5 steps (GET /api/home `steps`). */
export function LearnerStepsCard({ steps }) {
  const { t } = useT()
  const most = Math.max(1, ...steps.steps.map((s) => s.count))
  return (
    <Card aria-labelledby="home-steps-title">
      <h2 className="text-lg font-semibold text-ink" id="home-steps-title">{t('home.steps.title')}</h2>
      <p className="mt-1 text-sm text-muted">{t('home.steps.total', { count: steps.total })}</p>
      <ul className="mt-3 space-y-1">
        {steps.steps.map((step, i) => {
          const name = t('learners.stepOf', { number: i + 1, step: t(`tracker.step.${step.key}`) })
          return (
            <li key={step.key}>
              <Link
                aria-label={t('home.steps.row', { step: name, count: step.count })}
                className="block rounded-lg px-2 py-2 hover:bg-ground"
                to={`/learners?step=${step.key}`}
              >
                <span className="flex items-center justify-between text-sm">
                  <span className="text-body2">{name}</span>
                  <strong className="font-semibold text-ink">{step.count}</strong>
                </span>
                <span aria-hidden="true" className="mt-1.5 block h-2 rounded-full bg-line-soft">
                  <span className="block h-2 rounded-full bg-primary" style={{ width: `${(step.count / most) * 100}%` }} />
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
      <Link className="mt-2 inline-flex min-h-11 items-center px-2 text-sm font-semibold text-primary hover:underline" to="/learners">
        {t('home.steps.all')} <span aria-hidden="true">&nbsp;→</span>
      </Link>
    </Card>
  )
}

/** "Coming up": the next dated things in 30 days (GET /api/home `coming_up`), soonest first. */
export function ComingUpCard({ items }) {
  const { t, lang } = useT()
  const locale = lang === 'fil' ? 'fil-PH' : 'en-PH'
  return (
    <Card aria-labelledby="home-coming-title">
      <h2 className="text-lg font-semibold text-ink" id="home-coming-title">{t('home.coming.title')}</h2>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{t('home.coming.none')}</p>
      ) : (
        <ul className="mt-3 space-y-1">
          {items.map((item) => {
            const day = localDate(item.date)
            const left = daysFromToday(day)
            const when = left <= 0 ? t('home.coming.today') : left === 1 ? t('home.coming.tomorrow') : t('home.coming.inDays', { count: left })
            const title = t(`home.coming.${item.kind}`, { name: item.label })
            const detail = item.kind === 'goal_review' ? `${when} · ${t('home.coming.goals', { count: item.count })}` : when
            const content = (
              <>
                <span
                  aria-hidden="true"
                  className={`flex w-12 shrink-0 flex-col items-center rounded-lg py-1.5 leading-tight font-bold ${left <= SOON_DAYS ? 'bg-amber-tint text-amber-text' : 'bg-line-soft text-primary-dark'}`}
                >
                  <span className="text-xs uppercase">{day.toLocaleDateString(locale, { month: 'short' })}</span>
                  <span>{day.getDate()}</span>
                </span>
                <span className="min-w-0 text-sm">
                  <span className="sr-only">{day.toLocaleDateString(locale, { month: 'long', day: 'numeric' })}: </span>
                  <strong className={`block font-semibold ${item.to ? 'text-primary' : 'text-ink'}`}>{title}</strong>
                  <span className="block text-muted">{detail}</span>
                </span>
              </>
            )
            const row = 'flex min-h-11 items-start gap-3 rounded-lg px-2 py-1.5'
            return (
              <li key={`${item.kind}-${item.date}-${item.learner_id ?? item.label}`}>
                {item.to ? <Link className={`${row} hover:bg-ground`} to={item.to}>{content}</Link> : <div className={row}>{content}</div>}
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
