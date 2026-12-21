import { Link } from 'react-router-dom'

import { secondaryButtonClass } from '../../shared/forms/styles'
import useT from '../../shared/i18n/useT'

const KINDS = ['recent_ieps', 'recent_evaluations']

/** "Finalized Jan 9 by Maria Reyes · 4 goals · Version 2" (older servers send only the version or year). */
function details(item, kind, t, locale) {
  const parts = []
  if (item.finalized_at) {
    const date = new Date(item.finalized_at).toLocaleDateString(locale, { month: 'short', day: 'numeric' })
    parts.push(item.finalized_by_name ? t('home.recent.finalized', { date, name: item.finalized_by_name }) : t('home.recent.finalizedOn', { date }))
  }
  if (item.goal_count != null) parts.push(t('home.recent.goals', { count: item.goal_count }))
  parts.push(kind === 'recent_ieps'
    ? t('home.recent.version', { number: item.sublabel.replace(/^v/, '') })
    : t('home.schoolYear', { year: item.sublabel }))
  return parts.join(' · ')
}

/** Finalized IEPs and evaluations of the last 30 days, newest first in each group. View only. */
export default function RecentlyFinished({ cards }) {
  const { t, lang } = useT()
  const locale = lang === 'fil' ? 'fil-PH' : 'en-PH'
  const recent = KINDS.map((key) => cards.find((c) => c.key === key)).filter(Boolean)
  const total = recent.reduce((sum, c) => sum + c.count, 0)
  const shown = recent.reduce((sum, c) => sum + c.items.length, 0)
  return (
    <section aria-labelledby="recently-finished" className="rounded-card border border-line bg-surface p-4 sm:p-5">
      <h2 className="text-lg font-semibold text-ink" id="recently-finished">{t('home.recent.title')}</h2>
      <p className="mt-0.5 text-sm text-muted">{t(total ? 'home.recent.when' : 'home.recent.none')}</p>
      {total > 0 && (
        <ul className="mt-2 divide-y divide-line-soft">
          {recent.flatMap((card) => card.items.map((item) => (
            <li className="flex items-center gap-3 py-3" key={item.to}>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">{t(`home.recent.${card.key}`, { name: item.label })}</p>
                <p className="text-sm text-muted">{details(item, card.key, t, locale)}</p>
              </div>
              <Link aria-label={t(`home.recent.${card.key}.open`, { name: item.label })} className={secondaryButtonClass} to={item.to}>{t('home.recent.open')}</Link>
            </li>
          )))}
        </ul>
      )}
      {total > shown && <p className="pt-2 text-sm text-muted">{t('home.recent.more', { count: total - shown })}</p>}
    </section>
  )
}
