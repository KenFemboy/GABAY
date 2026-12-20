import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import useT from '../i18n/useT'
import { ToastContext } from './context'

export const TOAST_MS = 10_000

/**
 * One toast at a time, bottom of the screen, announced politely. A toast can carry one
 * action (usually Undo). It stays 10 s, and the timer pauses while hovered or focused.
 */
export function ToastProvider({ children }) {
  const { t } = useT()
  const [toast, setToast] = useState(null)
  const [paused, setPaused] = useState(false)
  const timer = useRef(null)

  const dismiss = useCallback(() => setToast(null), [])
  const show = useCallback((next) => setToast({ id: Date.now(), ...next }), [])

  useEffect(() => {
    if (!toast || paused) return undefined
    timer.current = setTimeout(() => setToast(null), toast.duration ?? TOAST_MS)
    return () => clearTimeout(timer.current)
  }, [toast, paused])

  const runAction = async (current) => {
    setToast(null)
    await current.onAction?.()
  }

  const value = useMemo(() => ({ show, dismiss }), [show, dismiss])
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4" role="status">
        {toast && (
          <div
            className="pointer-events-auto flex max-w-lg items-center gap-4 rounded-xl bg-ink px-4 py-2 text-white shadow-lg"
            key={toast.id}
            onBlur={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
          >
            <span>{toast.message}</span>
            {toast.actionLabel && (
              <button className="min-h-11 rounded-lg px-3 font-semibold text-primary-tint hover:underline" onClick={() => runAction(toast)} type="button">
                {toast.actionLabel}
              </button>
            )}
            <button aria-label={t('common.close')} className="min-h-11 min-w-11 rounded-lg text-line-strong hover:text-white" onClick={dismiss} type="button">✕</button>
          </div>
        )}
      </div>
    </ToastContext.Provider>
  )
}
