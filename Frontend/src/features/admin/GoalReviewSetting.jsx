import { useEffect, useId, useState } from 'react'

import { getAppSettings, updateAppSettings } from '../../api/settingsApi'
import Alert from '../../shared/components/Alert'
import useConfirm from '../../shared/hooks/useConfirm'
import useT from '../../shared/i18n/useT'
import { getErrorMessage } from '../../shared/utils/apiError'

/**
 * "A second Coordinator activates new goals" (GOAL_REVIEW_SECOND_PERSON). Only the Administrator
 * changes it, for a school with one Coordinator; everyone else sees what it is.
 */
export default function GoalReviewSetting({ canChange }) {
  const { t } = useT()
  const [confirm, confirmDialog] = useConfirm()
  const [on, setOn] = useState(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState({ message: null, error: null })
  const id = useId()

  useEffect(() => {
    let active = true
    getAppSettings()
      .then(({ data }) => { if (active) setOn(data.goal_review_second_person) })
      .catch((err) => { if (active) setStatus({ message: null, error: getErrorMessage(err) }) })
    return () => { active = false }
  }, [])

  const change = async (next) => {
    if (!next && !(await confirm({
      title: t('settings.goalReview.offTitle'),
      message: t('settings.goalReview.offText'),
      confirmLabel: t('settings.goalReview.offConfirm'),
    }))) return
    setBusy(true)
    setStatus({ message: null, error: null })
    try {
      const { data } = await updateAppSettings({ goal_review_second_person: next })
      setOn(data.goal_review_second_person)
      setStatus({ message: t(next ? 'settings.goalReview.savedOn' : 'settings.goalReview.savedOff'), error: null })
    } catch (err) {
      setStatus({ message: null, error: getErrorMessage(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby={`${id}-title`} className="space-y-2 rounded-xl border border-line bg-surface p-4">
      <h2 className="text-lg font-semibold" id={`${id}-title`}>{t('settings.goalReview.title')}</h2>
      {on === null && !status.error && <p className="text-muted">{t('common.loading')}</p>}
      {on !== null && (canChange ? (
        <div className="flex items-start gap-3">
          <input aria-describedby={`${id}-hint`} checked={on} className="mt-3 h-5 w-5 shrink-0 accent-primary" disabled={busy} id={id} onChange={(e) => change(e.target.checked)} type="checkbox" />
          <div>
            <label className="flex min-h-11 cursor-pointer items-center font-medium text-ink" htmlFor={id}>{t('settings.goalReview.label')}</label>
            <p className="text-sm text-muted" id={`${id}-hint`}>{t('settings.goalReview.hint')}</p>
          </div>
        </div>
      ) : (
        <p className="text-body2">{t(on ? 'settings.goalReview.isOn' : 'settings.goalReview.isOff')}</p>
      ))}
      <div aria-live="polite">
        {status.message && <Alert tone="success">{status.message}</Alert>}
      </div>
      {status.error && <Alert>{status.error}</Alert>}
      {confirmDialog}
    </section>
  )
}
