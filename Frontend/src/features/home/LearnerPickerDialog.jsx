import { useEffect, useId, useRef } from 'react'

import { BUTTON_VARIANTS } from '../../shared/forms/styles'
import useT from '../../shared/i18n/useT'
import LearnerSearch from '../learners/LearnerSearch'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled])'

/**
 * "Add a report for which learner?": the header's learner search in a dialog. The cursor starts in
 * the search box; Esc (with an empty box), Cancel and the backdrop close it.
 */
export default function LearnerPickerDialog({ title, onPick, onCancel }) {
  const { t } = useT()
  const id = useId()
  const box = useRef(null)

  useEffect(() => {
    const openedBy = document.activeElement
    box.current.querySelector('input')?.focus()
    return () => { if (openedBy?.isConnected) openedBy.focus() }
  }, [])

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onCancel()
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
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-ink/50 p-4 pt-16 sm:items-center sm:pt-4" onClick={onCancel} onKeyDown={onKeyDown}>
      <div
        aria-describedby={`${id}-hint`}
        aria-labelledby={`${id}-title`}
        aria-modal="true"
        className="w-full max-w-lg rounded-card bg-surface p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
        ref={box}
        role="dialog"
      >
        <h2 className="text-lg font-bold text-ink" id={`${id}-title`}>{title}</h2>
        <p className="mt-1 text-sm text-body2" id={`${id}-hint`}>{t('home.pick.hint')}</p>
        <LearnerSearch className="mt-4 max-w-none!" label={t('home.pick.label')} onPick={onPick} shortcut={false} />
        <div className="mt-5 flex justify-end">
          <button className={BUTTON_VARIANTS.secondary} onClick={onCancel} type="button">{t('confirm.cancel')}</button>
        </div>
      </div>
    </div>
  )
}
