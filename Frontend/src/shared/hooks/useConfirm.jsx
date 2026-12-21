import { useCallback, useState } from 'react'

import ConfirmDialog from '../components/ConfirmDialog'

/**
 * The shared ConfirmDialog, used like the browser's own confirm():
 *   const [confirm, confirmDialog] = useConfirm()
 *   if (!(await confirm({ title, message, confirmLabel, danger }))) return
 *   …and render {confirmDialog} once in the component.
 * Options: cancelLabel; focusConfirm (focus starts on the confirm button); dismissable (Esc and the
 * backdrop answer null, so "neither" differs from the cancel button's false).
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
      focusConfirm={asking.focusConfirm}
      onCancel={() => answer(false)}
      onConfirm={() => answer(true)}
      onDismiss={asking.dismissable ? () => answer(null) : undefined}
      title={asking.title}
    >
      {asking.message}
    </ConfirmDialog>
  )
  return [confirm, dialog]
}
