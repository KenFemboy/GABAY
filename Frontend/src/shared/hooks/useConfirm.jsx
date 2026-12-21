import { useCallback, useState } from 'react'

import ConfirmDialog from '../components/ConfirmDialog'

/**
 * The shared ConfirmDialog, used like the browser's own confirm():
 *   const [confirm, confirmDialog] = useConfirm()
 *   if (!(await confirm({ title, message, confirmLabel, danger }))) return
 *   …and render {confirmDialog} once in the component.
 */
export default function useConfirm() {
  const [asking, setAsking] = useState(null)

  const confirm = useCallback((options) => new Promise((resolve) => setAsking({ ...options, resolve })), [])

  const answer = (value) => {
    asking.resolve(value)
    setAsking(null)
  }

  const dialog = asking && (
    <ConfirmDialog
      cancelLabel={asking.cancelLabel}
      confirmLabel={asking.confirmLabel}
      danger={asking.danger}
      onCancel={() => answer(false)}
      onConfirm={() => answer(true)}
      title={asking.title}
    >
      {asking.message}
    </ConfirmDialog>
  )
  return [confirm, dialog]
}
