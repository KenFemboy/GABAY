import { useEffect, useId, useRef } from 'react'

import { BUTTON_VARIANTS } from '../forms/styles'
import useT from '../i18n/useT'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])'

/**
 * Asks before something that is hard to undo. Replaces the browser's own confirm(), which cannot be styled,
 * translated or read in context. Focus starts on Cancel (on the confirm button with `focusConfirm`),
 * stays inside, and goes back afterwards. Esc and the backdrop cancel, or call `onDismiss` when given.
 * `danger` gives the confirm button the danger look.
 */
export default function ConfirmDialog({ title, children, confirmLabel, cancelLabel, danger = false, focusConfirm = false, onConfirm, onCancel, onDismiss }) {
  const { t } = useT()
  const id = useId()
  const box = useRef(null)
  const cancelButton = useRef(null)
  const confirmButton = useRef(null)
  const dismiss = onDismiss ?? onCancel

  useEffect(() => {
    const openedBy = document.activeElement
    ;(focusConfirm ? confirmButton : cancelButton).current?.focus()
    return () => { if (openedBy?.isConnected) openedBy.focus() }
    // Only where focus starts when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      dismiss()
    }
    if (e.key !== 'Tab') return
    const items = [...box.current.querySelectorAll(FOCUSABLE)]
    const edge = e.shiftKey ? items[0] : items.at(-1)
    if (document.activeElement === edge || !box.current.contains(document.activeElement)) {
      e.preventDefault()
      const next = e.shiftKey ? items.at(-1) : items[0]
      next.focus()
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-4 sm:items-center" onClick={dismiss} onKeyDown={onKeyDown}>
      <div
        aria-describedby={`${id}-text`}
        aria-labelledby={`${id}-title`}
        aria-modal="true"
        className="w-full max-w-md rounded-card bg-surface p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
        ref={box}
        role="alertdialog"
      >
        <h2 className="text-lg font-bold text-ink" id={`${id}-title`}>{title}</h2>
        <div className="mt-2 text-body2" id={`${id}-text`}>{children}</div>
        <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button className={BUTTON_VARIANTS.secondary} onClick={onCancel} ref={cancelButton} type="button">{cancelLabel ?? t('confirm.cancel')}</button>
          <button className={danger ? BUTTON_VARIANTS.danger : BUTTON_VARIANTS.primary} onClick={onConfirm} ref={confirmButton} type="button">{confirmLabel}</button>
        </div>
      </div>
    </div>
  )
}
