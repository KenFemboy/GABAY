import { Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { getHome } from '../../api/homeApi'
import { NAV_ITEMS } from '../../app/navigation'
import { ROLE_LABELS, ROLES } from '../../auth/roles'
import useAuth from '../../auth/useAuth'
import useT from '../../shared/i18n/useT'
import Alert from '../../shared/components/Alert'
import Button from '../../shared/components/Button'
import TodoCard from '../../shared/components/TodoCard'
import useToast from '../../shared/toast/useToast'
import { getErrorMessage } from '../../shared/utils/apiError'
import DashboardSummary from '../dashboard/DashboardSummary'
import { ComingUpCard, LearnerStepsCard } from './CoordinatorOverview'
import LearnerPickerDialog from './LearnerPickerDialog'
import RecentlyFinished from './RecentlyFinished'
import TeacherWeek from './TeacherWeek'

const isWeek = (card) => card.key === 'log_week' || card.key === 'logged_week'
const isRecent = (card) => card.key.startsWith('recent_')
/** Monday of this week, the same start the server uses for "logged this week". */
const monday = () => {
  const d = new Date()
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}

/** Administrator cards that say why they matter, and how their second column reads. */
const WHY = ['accounts_waiting', 'teachers_unassigned', 'unusual_signins']
const SUBLABEL = {
  accounts_waiting: (value) => ROLE_LABELS[value] ?? value,
  unusual_signins: (value, t) => t('home.attempts', { count: Number(value) }),
}

const HEALTH_VALUE = { ok: 'health.ok', missing: 'health.missing' }

/** Each role opens on its to-do list (docs/FRONTEND_DESIGN_GUIDE.txt section 6). */
export default function HomePage() {
  const { user } = useAuth()
  const { t, lang } = useT()
  const toast = useToast()
  const location = useLocation()
  const navigate = useNavigate()
  const [state, setState] = useState({ loading: true, error: null, data: null })
  const [picking, setPicking] = useState(false)
  const noAccess = Boolean(location.state?.noAccess)

  // Sent here from a page this role can't open (auth/ProtectedRoute.jsx, auth/NoAccessWatcher.jsx).
  useEffect(() => {
    if (!noAccess) return
    toast.show({ message: t('noAccess.message') })
    navigate('.', { replace: true, state: null }) // not again after a reload
  }, [noAccess, toast, t, navigate])

  useEffect(() => {
    let active = true
    getHome()
      .then(({ data }) => { if (active) setState({ loading: false, error: null, data }) })
      .catch((err) => { if (active) setState({ loading: false, error: getErrorMessage(err), data: null }) })
    return () => { active = false }
  }, [])

  const isTeacher = user.role === ROLES.TEACHER
  const others = NAV_ITEMS.filter((i) => i.to !== '/dashboard' && i.roles.includes(user.role))
  const all = state.data?.cards ?? []
  // Teachers cannot open the alerts page, so their "falling behind" card links to each learner only.
  const cards = isTeacher ? all.filter((c) => !isWeek(c)).map((c) => (c.key === 'goals_behind' ? { ...c, to: null } : c)) : all.filter((c) => !isRecent(c))
  const firstName = user.name.split(' ')[0]
  const isAdmin = user.role === ROLES.SYSTEM_ADMIN
  const isHead = user.role === ROLES.SCHOOL_HEAD
  const isCoordinator = user.role === ROLES.SNED_COORDINATOR
  const overview = isCoordinator && state.data?.steps ? state.data : null
  const urgent = all.filter((c) => c.tone === 'alert' || c.tone === 'check').length

  return (
    <div className={`space-y-6 ${isTeacher ? 'mx-auto max-w-xl' : ''}`}>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-ink">{t('home.greeting', { name: firstName })}</h1>
          {isTeacher && (
            <p className="mt-1 text-body2">
              {t('home.weekOf', { date: monday().toLocaleDateString(lang === 'fil' ? 'fil-PH' : 'en-PH', { month: 'long', day: 'numeric' }) })}
            </p>
          )}
          {state.data && <p className="mt-1 text-muted">{t('home.schoolYear', { year: state.data.school_year })}</p>}
          {isHead && <p className="mt-1 text-body2">{t('home.viewOnly')}</p>}
          {isAdmin && urgent > 0 && <p className="mt-1 text-body2">{t('home.needYou', { count: urgent })}</p>}
        </div>
        {isCoordinator && (
          <div className="flex flex-wrap gap-2.5">
            <Button icon={Plus} to="/learners/new" variant="secondary">{t('learners.add')}</Button>
            <Button aria-haspopup="dialog" icon={Plus} onClick={() => setPicking(true)}>{t('reports.add')}</Button>
          </div>
        )}
      </header>
      {picking && (
        <LearnerPickerDialog
          onCancel={() => setPicking(false)}
          onPick={(learner) => navigate(`/learners/${learner.id}/reports/new`)}
          title={t('home.pick.title')}
        />
      )}

      {state.loading && <p className="text-muted">{t('home.loading')}</p>}
      {state.error && <Alert>{state.error}</Alert>}

      {isTeacher && state.data && <TeacherWeek cards={all.filter(isWeek)} />}

      {/* The Coordinator's overview sits beside the to-do cards; on phones it comes after them. */}
      <div className={overview ? 'grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : ''}>
        <div className="space-y-6">
          {state.data && (isTeacher ? all : cards).length === 0 && (
            <p className="rounded-xl bg-primary-tint px-4 py-6 text-center text-primary">✓ {t('home.allClear')}</p>
          )}

          <div className={`grid gap-4 ${isTeacher ? '' : overview ? 'md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2' : 'md:grid-cols-2'}`}>
            {cards.map((card) => {
              if (card.key === 'system_health') {
                return (
                  <TodoCard card={card} key={card.key} title={t(card.tone === 'done' ? 'home.systemOk' : 'home.systemProblem')}>
                    <ul className="space-y-1 text-sm">
                      {card.items.map((item) => (
                        <li className="flex min-h-11 items-center justify-between px-2" key={item.label}>
                          <span>{t(`health.${item.label}`)}</span>
                          <span className={item.sublabel === 'missing' ? 'font-medium text-danger-text' : 'text-muted'}>
                            {HEALTH_VALUE[item.sublabel] ? t(HEALTH_VALUE[item.sublabel]) : item.sublabel}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </TodoCard>
                )
              }
              const sublabel = SUBLABEL[card.key]
              return (
                <TodoCard
                  card={sublabel ? { ...card, items: card.items.map((item) => ({ ...item, sublabel: sublabel(item.sublabel, t) })) } : card}
                  key={card.key}
                  why={WHY.includes(card.key) ? t(`home.card.${card.key}.why`) : undefined}
                />
              )
            })}
          </div>
        </div>
        {overview && (
          <div className="space-y-6">
            <LearnerStepsCard steps={overview.steps} />
            <ComingUpCard items={overview.coming_up ?? []} />
          </div>
        )}
      </div>

      {isHead && (
        <section aria-label={t('home.overview')}>
          <DashboardSummary />
        </section>
      )}
      {isHead && state.data && <RecentlyFinished cards={all} />}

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
