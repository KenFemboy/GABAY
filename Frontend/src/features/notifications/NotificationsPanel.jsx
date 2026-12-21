import { useRef } from 'react'
import { Link } from 'react-router-dom'

import SidePanel from '../../shared/components/SidePanel'
import { BUTTON_VARIANTS } from '../../shared/forms/styles'
import useT from '../../shared/i18n/useT'
import { sentence } from './sentence'
import useNotifications from './useNotifications'

/** The bell's side panel: newest first, each sentence links to its record. */
export default function NotificationsPanel() {
  const { t, lang } = useT()
  const { items, unread, total, closePanel, markAll, markOne } = useNotifications()
  const locale = lang === 'fil' ? 'fil-PH' : 'en-PH'
  const list = useRef(null)

  const onMarkAll = async () => {
    // The button goes away once nothing is unread: keep focus inside the panel.
    list.current?.closest('[role="dialog"]')?.querySelector('h2')?.focus()
    await markAll()
  }

  return (
    <SidePanel
      actions={unread > 0 && (
        <button className={`${BUTTON_VARIANTS.ghost} text-sm`} onClick={onMarkAll} type="button">{t('notify.markAll')}</button>
      )}
      closeLabel={t('notify.close')}
      onClose={closePanel}
      title={t('notify.title')}
    >
      <div ref={list}>
        {items.length === 0 ? (
          <p className="py-3 text-body2">{t('notify.none')}</p>
        ) : (
          <ul className="-mx-2 divide-y divide-line-soft">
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
        {total > items.length && <p className="py-3 text-sm text-muted">{t('notify.latest', { count: items.length })}</p>}
      </div>
    </SidePanel>
  )
}
