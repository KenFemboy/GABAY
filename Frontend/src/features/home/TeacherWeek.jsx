import { Plus, WifiOff } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import useAuth from '../../auth/useAuth'
import Avatar from '../../shared/components/Avatar'
import StatusPill from '../../shared/components/StatusPill'
import { cardClass, primaryButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import useOnline from '../../shared/hooks/useOnline'
import useT from '../../shared/i18n/useT'
import { waitingDrafts } from '../quicklog/drafts'

/** The Teacher's week: one big "Log the week" button, then a card per learner (guide §6). */
export default function TeacherWeek({ cards }) {
  const { t, lang } = useT()
  const { user } = useAuth()
  const online = useOnline()
  const [drafts] = useState(() => waitingDrafts(user.id))
  const learners = cards.map((card) => ({ ...card.items[0], logged: card.key === 'logged_week', date: card.items[0].sublabel }))
  const waiting = learners.filter((l) => !l.logged)
  const next = waiting[0] ?? learners[0]
  const weekday = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString(lang === 'fil' ? 'fil-PH' : 'en-PH', { weekday: 'long' })

  return (
    <>
      {!online && drafts.length > 0 && (
        <p className="flex items-start gap-3 rounded-card bg-info-tint p-3 text-info" role="status">
          <WifiOff aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
          <span><strong>{t('home.offline')}</strong> {t('home.offlineDrafts', { count: drafts.length })}</span>
        </p>
      )}

      {next && (
        <div>
          <Link className={`${primaryButtonClass} min-h-16! w-full text-lg`} to={`/learners/${next.learner_id}/log`}>
            <Plus aria-hidden="true" className="h-6 w-6" /> {t('quicklog.open')}
          </Link>
          <p className="mt-1.5 text-center text-sm text-muted">{t('home.startsWith', { name: next.label })}</p>
        </div>
      )}

      {learners.length > 0 && (
        <section aria-labelledby="my-learners" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 className="text-lg font-semibold text-ink" id="my-learners">{t('home.myLearners')}</h2>
            <p className="text-sm text-muted">{t('home.notLogged', { open: waiting.length, total: learners.length })}</p>
          </div>
          <ul className="space-y-2.5">
            {learners.map((l) => (
              <li className={`${cardClass} flex items-center gap-3 p-3.5`} key={l.learner_id}>
                <Avatar name={l.label} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">{l.label}</p>
                  <StatusPill className="mt-1" label={l.logged ? t('home.card.logged_week', { count: 1, date: weekday(l.date) }) : t('home.card.log_week', { count: 1 })} variant={l.logged ? 'done' : 'check'} />
                  {drafts.includes(l.learner_id) && <p className="mt-1 text-sm text-info">{t('home.draftWaiting')}</p>}
                </div>
                {l.logged && !drafts.includes(l.learner_id)
                  ? <Link aria-label={t('home.viewLearner', { name: l.label })} className={secondaryButtonClass} to={`/learners/${l.learner_id}?tab=progress`}>{t('home.view')}</Link>
                  : <Link aria-label={t('home.logLearner', { name: l.label })} className={secondaryButtonClass} to={`/learners/${l.learner_id}/log`}>{t('home.log')}</Link>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
