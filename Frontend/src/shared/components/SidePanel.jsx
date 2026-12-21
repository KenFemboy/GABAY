import { X } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])'

/**
 * A panel that slides in from the right (notifications, help). Focus starts on the title and
 * goes back to the button that opened it; Tab stays inside; Esc, the close button and the
 * backdrop close it. `actions` sit next to the close button.
 * Rendered in document.body: opened from the sidebar, which is sticky on wide screens (its own
 * stacking context), the page's search box would otherwise cover the panel's close button.
 */
export default function SidePanel({ title, closeLabel, onClose, actions, children }) {
  const id = useId()
  const box = useRef(null)
  const heading = useRef(null)

  useEffect(() => {
    const openedBy = document.activeElement
    heading.current?.focus()
    // Esc works wherever focus is (it can fall to the page when a button inside disappears).
    const onEscape = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onEscape)
    return () => {
      document.removeEventListener('keydown', onEscape)
      if (openedBy?.isConnected) openedBy.focus()
    }
  }, [onClose])

  const onKeyDown = (e) => {
    if (e.key !== 'Tab') return
    const found = [...box.current.querySelectorAll(FOCUSABLE)]
    const active = document.activeElement
    const outside = !box.current.contains(active)
    if (e.shiftKey && (active === found[0] || active === heading.current || outside)) {
      e.preventDefault()
      found.at(-1).focus()
    } else if (!e.shiftKey && (active === found.at(-1) || outside)) {
      e.preventDefault()
      found[0].focus()
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end bg-ink/40" onClick={onClose} onKeyDown={onKeyDown}>
      <section
        aria-labelledby={`${id}-title`}
        aria-modal="true"
        className="flex h-full w-full max-w-md flex-col bg-surface shadow-xl"
        onClick={(e) => e.stopPropagation()}
        ref={box}
        role="dialog"
      >
        <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
          <h2 className="text-lg font-bold text-ink outline-none" id={`${id}-title`} ref={heading} tabIndex={-1}>{title}</h2>
          <div className="flex items-center gap-1">
            {actions}
            <button
              aria-label={closeLabel}
              className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-control text-body2 hover:bg-ground"
              onClick={onClose}
              type="button"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>
        </header>
        <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-5">{children}</div>
      </section>
    </div>,
    document.body,
  )
}
