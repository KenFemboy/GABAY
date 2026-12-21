import { useState } from 'react'

import { updateAssessmentStatus } from '../../api/assessmentApi'
import Alert from '../../shared/components/Alert'
import { secondaryButtonClass } from '../../shared/forms/styles'
import useConfirm from '../../shared/hooks/useConfirm'
import useT from '../../shared/i18n/useT'
import { getErrorMessage } from '../../shared/utils/apiError'
import { MOVE_LABELS } from './constants'

const label = (status) => MOVE_LABELS[status] ?? status

/** The question before a move that matters, or null. */
function confirmKey(current, target) {
  if (target === 'finalized') return 'confirm.done'
  if (current === 'finalized') return 'confirm.reopen'
  return null
}

/** Coordinator-only buttons for the next allowed statuses (sent by the backend). */
export default function StatusControl({ assessment, onChanged }) {
  const { t } = useT()
  const [confirm, confirmDialog] = useConfirm()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const targets = assessment.next_statuses ?? []
  if (targets.length === 0) return null

  const move = async (target) => {
    const key = confirmKey(assessment.processing_status, target)
    if (key && !(await confirm({ title: t(`${key}.title`), message: t(`${key}.body`), confirmLabel: t(`${key}.ok`) }))) return
    setBusy(true)
    setError(null)
    try {
      const { data } = await updateAssessmentStatus(assessment.id, target)
      onChanged(data, target === 'finalized' ? 'Report marked as done.' : 'Status updated.')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {targets.map((target) => (
          <button
            className={`${secondaryButtonClass} px-3 py-1 text-sm`}
            disabled={busy}
            key={target}
            onClick={() => move(target)}
            type="button"
          >
            {assessment.processing_status === 'finalized' ? 'Reopen' : label(target)}
          </button>
        ))}
      </div>
      {error && <Alert>{error}</Alert>}
      {confirmDialog}
    </div>
  )
}
