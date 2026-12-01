import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { getHome } from '../../api/homeApi'
import { NAV_ITEMS } from '../../app/navigation'
import { ROLES } from '../../auth/roles'
import useAuth from '../../auth/useAuth'
import useT from '../../shared/i18n/useT'
import Alert from '../../shared/components/Alert'
import TodoCard from '../../shared/components/TodoCard'
import { getErrorMessage } from '../../shared/utils/apiError'
import DashboardSummary from '../dashboard/DashboardSummary'

const HEALTH_VALUE = { ok: 'health.ok', missing: 'health.missing' }

/** Each role opens on its to-do list (docs/FRONTEND_DESIGN_GUIDE.txt section 6). */
export default function HomePage() {
  const { user } = useAuth()
  const { t } = useT()
  const [state, setState] = useState({ loading: true, error: null, data: null })

  useEffect(() => {
    let active = true
    getHome()
      .then(({ data }) => { if (active) setState({ loading: false, error: null, data }) })
      .catch((err) => { if (active) setState({ loading: false, error: getErrorMessage(err), data: null }) })
    return () => { active = false }
  }, [])

  const isTeacher = user.role === ROLES.TEACHER
  const others = NAV_ITEMS.filter((i) => i.to !== '/dashboard' && i.roles.includes(user.role))
  const cards = state.data?.cards ?? []
  const firstName = user.name.split(' ')[0]

  return (
    <div className={`space-y-6 ${isTeacher ? 'mx-auto max-w-xl' : ''}`}>
      <header>
        <h1 className="text-3xl font-bold text-ink">{t('home.greeting', { name: firstName })}</h1>
        {state.data && <p className="mt-1 text-muted">{t('home.schoolYear', { year: state.data.school_year })}</p>}
      </header>

      {state.loading && <p className="text-muted">{t('home.loading')}</p>}
      {state.error && <Alert>{state.error}</Alert>}

      {state.data && cards.length === 0 && (
        <p className="rounded-xl bg-status-done-bg px-4 py-6 text-center text-status-done-fg">✓ {t('home.allClear')}</p>
      )}

      {isTeacher && cards.some((c) => c.key === 'log_week' || c.key === 'logged_week') && (
        <h2 className="text-lg font-semibold text-ink">{t('home.myLearners')}</h2>
      )}

      <div className={`grid gap-4 ${isTeacher ? '' : 'md:grid-cols-2'}`}>
        {cards.map((card) => {
          if (card.key === 'log_week' || card.key === 'logged_week') {
            const item = card.items[0]
            return (
              <TodoCard card={card} key={`${card.key}-${item.learner_id}`} title={item.label}>
                <p className="text-sm text-muted">
                  {t(`home.card.${card.key}`, { count: 1, date: item.sublabel })}
                </p>
              </TodoCard>
            )
          }
          if (card.key === 'system_health') {
            return (
              <TodoCard card={card} key={card.key}>
                <ul className="space-y-1 text-sm">
                  {card.items.map((item) => (
                    <li className="flex min-h-11 items-center justify-between px-2" key={item.label}>
                      <span>{t(`health.${item.label}`)}</span>
                      <span className={item.sublabel === 'missing' ? 'font-medium text-error-fg' : 'text-muted'}>
                        {HEALTH_VALUE[item.sublabel] ? t(HEALTH_VALUE[item.sublabel]) : item.sublabel}
                      </span>
                    </li>
                  ))}
                </ul>
              </TodoCard>
            )
          }
          return <TodoCard card={card} key={card.key} />
        })}
      </div>

      {user.role === ROLES.SCHOOL_HEAD && (
        <section aria-label={t('home.overview')}>
          <DashboardSummary />
        </section>
      )}

      {others.length > 0 && (
        <nav aria-label={t('home.everythingElse')} className="border-t border-line pt-4">
          <h2 className="text-sm font-medium text-muted">{t('home.everythingElse')}</h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {others.map((item) => (
              <li key={item.to}>
                <Link className="inline-flex min-h-11 items-center rounded-lg px-3 text-primary hover:bg-surface hover:underline" to={item.to}>
                  {t(item.labelKey)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  )
}
