import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { createSchoolYear, listSchoolYears, makeCurrentSchoolYear, updateSchoolYear } from '../../api/schoolYearApi'
import { ROLES } from '../../auth/roles'
import useAuth from '../../auth/useAuth'
import useConfirm from '../../shared/hooks/useConfirm'
import useT from '../../shared/i18n/useT'
import Alert from '../../shared/components/Alert'
import StatusChip from '../../shared/components/StatusChip'
import GoalReviewSetting from './GoalReviewSetting'
import { inputClass, primaryButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import { getErrorMessage, getFieldErrors } from '../../shared/utils/apiError'

/** Suggest the school year after the newest one (June 1 - May 31). */
function nextYearDefaults(items, current) {
  const newest = items[0]?.name ?? current
  const first = Number(newest.slice(0, 4)) + (items.length ? 1 : 0)
  return { name: `${first}-${first + 1}`, start_date: `${first}-06-01`, end_date: `${first + 1}-05-31` }
}

/** Set up school years and pick the current one (Admin); the Coordinator can view and start the rollover. */
export default function SchoolYearPage() {
  const { user } = useAuth()
  const { t } = useT()
  const [confirm, confirmDialog] = useConfirm()
  const isAdmin = user.role === ROLES.SYSTEM_ADMIN
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [message, setMessage] = useState(null)
  const [form, setForm] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const [editing, setEditing] = useState(null) // { id, start_date, end_date }

  const load = useCallback(() => listSchoolYears()
    .then(({ data: d }) => setData(d))
    .catch((err) => setError(getErrorMessage(err))), [])

  useEffect(() => { load() }, [load])

  const run = async (fn, okText) => {
    setError(null)
    setMessage(null)
    setFieldErrors({})
    try {
      await fn()
      setMessage(okText)
      await load()
    } catch (err) {
      setError(getErrorMessage(err))
      setFieldErrors(getFieldErrors(err))
    }
  }

  if (!data && !error) return <p className="text-muted">{t('common.loading')}</p>
  const items = data?.items ?? []
  const future = items.filter((y) => !y.is_current && y.name > data.current)

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold text-ink">{t('sy.title')}</h1>
        <p className="mt-1 text-muted">{t('sy.intro')}</p>
      </header>
      {message && <Alert tone="success">{message}</Alert>}
      {error && <Alert>{error}</Alert>}
      {data && !data.is_set_up && <Alert tone="info">{t('sy.notSetUp', { year: data.current })}</Alert>}

      <section className="rounded-xl bg-surface shadow">
        <table className="min-w-full text-left">
          <thead className="bg-ground text-sm text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">{t('sy.year')}</th>
              <th className="px-4 py-3 font-medium">{t('sy.dates')}</th>
              <th className="px-4 py-3 font-medium">{t('sy.status')}</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {items.length === 0 && <tr><td className="px-4 py-6 text-center text-muted" colSpan={4}>{t('sy.none')}</td></tr>}
            {items.map((y) => (
              <tr key={y.id}>
                <td className="px-4 py-3 font-semibold">{y.name}</td>
                <td className="px-4 py-3">
                  {editing?.id === y.id ? (
                    <div className="flex flex-wrap gap-2">
                      <input aria-label={t('sy.start')} className={`${inputClass} mt-0 w-auto`} onChange={(e) => setEditing((s) => ({ ...s, start_date: e.target.value }))} type="date" value={editing.start_date} />
                      <input aria-label={t('sy.end')} className={`${inputClass} mt-0 w-auto`} onChange={(e) => setEditing((s) => ({ ...s, end_date: e.target.value }))} type="date" value={editing.end_date} />
                    </div>
                  ) : `${y.start_date} → ${y.end_date}`}
                </td>
                <td className="px-4 py-3">{y.is_current ? <StatusChip label={t('sy.current')} status="done" /> : <span className="text-muted">—</span>}</td>
                <td className="px-4 py-3 text-right">
                  {isAdmin && (editing?.id === y.id ? (
                    <span className="flex justify-end gap-2">
                      <button className={`${primaryButtonClass} text-sm`} onClick={() => run(async () => { await updateSchoolYear(y.id, { start_date: editing.start_date, end_date: editing.end_date }); setEditing(null) }, t('sy.saved'))} type="button">{t('common.save')}</button>
                      <button className={`${secondaryButtonClass} text-sm`} onClick={() => setEditing(null)} type="button">{t('common.cancel')}</button>
                    </span>
                  ) : (
                    <span className="flex justify-end gap-2">
                      <button className={`${secondaryButtonClass} text-sm`} onClick={() => setEditing({ id: y.id, start_date: y.start_date, end_date: y.end_date })} type="button">{t('sy.changeDates')}</button>
                      {!y.is_current && (
                        <button className={`${secondaryButtonClass} text-sm`}
                          onClick={async () => {
                            if (await confirm({ title: t('sy.makeCurrentTitle', { year: y.name }), message: t('sy.makeCurrentConfirm', { year: y.name }), confirmLabel: t('sy.makeCurrent') })) {
                              run(() => makeCurrentSchoolYear(y.id), t('sy.madeCurrent', { year: y.name }))
                            }
                          }}
                          type="button">{t('sy.makeCurrent')}</button>
                      )}
                    </span>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {isAdmin && (form ? (
        <form className="space-y-3 rounded-xl bg-surface p-4 shadow" onSubmit={(e) => { e.preventDefault(); run(async () => { await createSchoolYear(form); setForm(null) }, t('sy.created', { year: form.name })) }}>
          <h2 className="text-lg font-semibold">{t('sy.add')}</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm font-medium">{t('sy.year')}
              <input className={inputClass} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="2027-2028" value={form.name} />
              {fieldErrors.name && <span className="text-sm text-danger-text">{fieldErrors.name}</span>}
            </label>
            <label className="text-sm font-medium">{t('sy.start')}
              <input className={inputClass} onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))} type="date" value={form.start_date} />
              {fieldErrors.start_date && <span className="text-sm text-danger-text">{fieldErrors.start_date}</span>}
            </label>
            <label className="text-sm font-medium">{t('sy.end')}
              <input className={inputClass} onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))} type="date" value={form.end_date} />
              {fieldErrors.end_date && <span className="text-sm text-danger-text">{fieldErrors.end_date}</span>}
            </label>
          </div>
          <div className="flex gap-2">
            <button className={primaryButtonClass} type="submit">{t('sy.add')}</button>
            <button className={secondaryButtonClass} onClick={() => setForm(null)} type="button">{t('common.cancel')}</button>
          </div>
        </form>
      ) : (
        <button className={secondaryButtonClass} onClick={() => setForm(nextYearDefaults(items, data.current))} type="button">+ {t('sy.add')}</button>
      ))}

      <section className="space-y-2 rounded-xl border border-line bg-surface p-4">
        <h2 className="text-lg font-semibold">{t('sy.rolloverTitle')}</h2>
        <p className="text-muted">{t('sy.rolloverIntro')}</p>
        {future.length > 0
          ? <Link className={primaryButtonClass} to={`/admin/school-year/rollover?to=${future[future.length - 1].id}`}>{t('sy.startRollover')}</Link>
          : <p className="text-sm text-muted">{t('sy.addFirst')}</p>}
      </section>
      <GoalReviewSetting canChange={isAdmin} />
      {confirmDialog}
    </div>
  )
}
