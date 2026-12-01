import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { getSystemHealth } from '../../api/schoolYearApi'
import { ROLE_LABELS } from '../../auth/roles'
import useT from '../../shared/i18n/useT'
import Alert from '../../shared/components/Alert'
import { secondaryButtonClass } from '../../shared/forms/styles'
import { getErrorMessage } from '../../shared/utils/apiError'

const LOOK = {
  ok: { icon: '✓', className: 'bg-status-done-bg text-status-done-fg' },
  warn: { icon: '!', className: 'bg-status-check-bg text-status-check-fg' },
  error: { icon: '▼', className: 'bg-error-bg text-error-fg' },
}
// Where the Administrator can fix a check (goal bank fixes are the SNED Coordinator's, so no link).
const FIX = { school_year: '/admin/school-year', signins: '/admin/audit?category=auth' }

/** System health for the Administrator: plain words, one line per check, what to do next. */
export default function HealthPage() {
  const { t } = useT()
  const [state, setState] = useState({ data: null, error: null })

  const load = useCallback(() => getSystemHealth()
    .then(({ data }) => setState({ data, error: null }))
    .catch((err) => setState({ data: null, error: getErrorMessage(err) })), [])
  useEffect(() => { load() }, [load])

  const { data, error } = state
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-ink">{t('health.title')}</h1>
          {data && <p className="mt-1 text-muted">{t('health.checkedAt', { time: new Date(data.checked_at).toLocaleString() })}</p>}
        </div>
        <button className={secondaryButtonClass} onClick={load} type="button">{t('health.refresh')}</button>
      </header>
      {error && <Alert>{error}</Alert>}
      {!data && !error && <p className="text-muted">{t('common.loading')}</p>}
      {data && (
        <>
          <p className={`rounded-xl p-4 font-semibold ${LOOK[data.status].className}`} role="status">
            {LOOK[data.status].icon} {t(`health.overall.${data.status}`)}
          </p>
          <ul className="space-y-3">
            {data.checks.map((check) => (
              <li className="flex gap-3 rounded-xl bg-surface p-4 shadow" key={check.key}>
                <span aria-hidden="true" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-semibold ${LOOK[check.status].className}`}>{LOOK[check.status].icon}</span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold text-ink">{t(`health.check.${check.key}`)}
                    <span className="sr-only">: {t(`health.status.${check.status}`)}</span></h2>
                  <p className="text-muted">{t(`health.detail.${check.key}.${check.detail}`, check.facts)}</p>
                  {check.status !== 'ok' && FIX[check.key] && (
                    <Link className="mt-1 inline-flex min-h-11 items-center text-primary hover:underline" to={FIX[check.key]}>{t('health.fix')}</Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <section className="rounded-xl bg-surface p-4 shadow">
            <h2 className="font-semibold text-ink">{t('health.counts')}</h2>
            <p className="text-muted">{t('health.learners', { count: data.counts.active_learners })}</p>
            <p className="text-muted">
              {Object.entries(data.counts.active_users_by_role).map(([role, n]) => `${ROLE_LABELS[role] ?? role}: ${n}`).join(' · ')}
            </p>
            <p className="mt-2 text-sm text-muted">{t('health.backup')}</p>
          </section>
        </>
      )}
    </div>
  )
}
