import { Bell } from 'lucide-react'

import useT from '../../shared/i18n/useT'
import useNotifications from './useNotifications'

/**
 * Opens the notifications panel. The count is written out ("3 new"), never a bare dot.
 * `compact` (phone top bar): the bell and the count only; the full label is the accessible name.
 */
export default function NotificationBell({ compact = false, className = '' }) {
  const { t } = useT()
  const notes = useNotifications()
  if (!notes) return null
  const { unread, openPanel, panelOpen } = notes
  const count = unread > 0 ? t('notify.count', { count: unread }) : null
  const label = count ? `${t('notify.title')}, ${count}` : t('notify.title')

  if (compact) {
    return (
      <button
        aria-expanded={panelOpen}
        aria-haspopup="dialog"
        aria-label={label}
        className={`inline-flex min-h-12 min-w-12 items-center justify-center gap-1.5 rounded-control border border-line-strong px-2.5 text-ink ${className}`}
        onClick={openPanel}
        type="button"
      >
        <Bell aria-hidden="true" className="h-5 w-5" />
        {count && <span className="whitespace-nowrap rounded-full bg-primary px-2 py-0.5 text-sm font-semibold text-white">{count}</span>}
      </button>
    )
  }
  return (
    <button
      aria-expanded={panelOpen}
      aria-haspopup="dialog"
      className={`flex min-h-11 w-full items-center gap-3 rounded-control px-3 font-medium text-body2 hover:bg-ground hover:text-ink ${className}`}
      onClick={openPanel}
      type="button"
    >
      <Bell aria-hidden="true" className="h-5 w-5 shrink-0" />
      <span className="flex-1 text-left">{t('notify.title')}</span>
      {count && <span className="whitespace-nowrap rounded-full bg-primary px-2 py-0.5 text-sm font-semibold text-white">{count}</span>}
    </button>
  )
}
