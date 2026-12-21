import { X } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import { Link } from 'react-router-dom'

import { BUTTON_VARIANTS } from '../../shared/forms/styles'
import useT from '../../shared/i18n/useT'
import { sentence } from './sentence'
import useNotifications from './useNotifications'

const FOCUSABLE = 'a[href], button:not([disabled])'

/** The bell's side panel: newest first, each sentence links to its record. Esc and the backdrop close it. */
export default function NotificationsPanel() {
  const { t, lang } = useT()
  const { items, unread, total, closePanel, markAll, markOne } = useNotifications()
  const locale = lang === 'fil' ? 'fil-PH' : 'en-PH'
  const id = useId()
  const box = useRef(null)

  const heading = () => box.current?.querySelector('h2')

  useEffect(() => {
    const openedBy = document.activeElement
    heading()?.focus()
    // Esc closes the panel wherever focus is (it can fall to the page when a button disappears).
    const onEscape = (e) => { if (e.key === 'Escape') closePanel() }
    document.addEventListener('keydown', onEscape)
    return () => {
      document.removeEventListener('keydown', onEscape)
      if (openedBy?.isConnected) openedBy.focus()
    }
  }, [closePanel])

  const onMarkAll = async () => {
    heading()?.focus() // the button goes away once nothing is unread
    await markAll()
  }

  const onKeyDown = (e) => {
    if (e.key !== 'Tab') return
    // Keep Tab inside the panel. Focus starts on the heading, which is before the first button.
    const found = [...box.current.querySelectorAll(FOCUSABLE)]
    const active = document.activeElement
    const outside = !box.current.contains(active)
    if (e.shiftKey && (active === found[0] || active.tagName === 'H2' || outside)) {
      e.preventDefault()
      found.at(-1).focus()
    } else if (!e.shiftKey && (active === found.at(-1) || outside)) {
      e.preventDefault()
      found[0].focus()
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-ink/40" onClick={closePanel} onKeyDown={onKeyDown}>
      <section
        aria-labelledby={`${id}-title`}
        aria-modal="true"
        className="flex h-full w-full max-w-md flex-col bg-surface shadow-xl"
        onClick={(e) => e.stopPropagation()}
        ref={box}
        role="dialog"
      >
        <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
          <h2 className="text-lg font-bold text-ink outline-none" id={`${id}-title`} tabIndex={-1}>{t('notify.title')}</h2>
          <div className="flex items-center gap-1">
            {unread > 0 && (
              <button className={`${BUTTON_VARIANTS.ghost} text-sm`} onClick={onMarkAll} type="button">{t('notify.markAll')}</button>
            )}
            <button
              aria-label={t('notify.close')}
              className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-control text-body2 hover:bg-ground"
              onClick={closePanel}
              type="button"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-2 py-2 sm:px-3">
          {items.length === 0 ? (
            <p className="px-2 py-6 text-body2">{t('notify.none')}</p>
          ) : (
            <ul className="divide-y divide-line-soft">
              {items.map((note) => {
                const text = sentence(note, t, locale)
                const when = new Date(note.created_at).toLocaleString(locale, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
                const body = (
                  <>
                    <span aria-hidden="true" className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${note.read_at ? 'bg-transparent' : 'bg-primary'}`} />
                    <span className="min-w-0">
                      <span className={`block ${note.read_at ? 'text-body2' : 'font-semibold text-ink'}`}>{text}</span>
                      <span className="block text-sm text-muted">
                        {!note.read_at && <><span className="font-medium text-primary-dark">{t('notify.new')}</span> · </>}
                        {when}
                      </span>
                    </span>
                  </>
                )
                const row = 'flex min-h-12 items-start gap-3 rounded-lg px-2 py-2.5'
                return (
                  <li key={note.id}>
                    {note.link ? (
                      <Link className={`${row} hover:bg-ground`} onClick={() => { markOne(note.id); closePanel() }} to={note.link}>{body}</Link>
                    ) : (
                      <div className={row}>{body}</div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {total > items.length && <p className="px-2 py-3 text-sm text-muted">{t('notify.latest', { count: items.length })}</p>}
        </div>
      </section>
    </div>
  )
}
