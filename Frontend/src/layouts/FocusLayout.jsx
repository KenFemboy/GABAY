import { ArrowLeft, CircleHelp } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'

import HelpPanel from '../features/help/HelpPanel'
import useT from '../shared/i18n/useT'

/**
 * One task, no sidebar: a top bar (Back + title + subtitle), the content, and a sticky bottom
 * action bar (`actions`). Used by the review and choose-goals screens.
 */
export default function FocusLayout({ backTo, backLabel, title, subtitle, aside, actions, children }) {
  const { t } = useT()
  const [helpOpen, setHelpOpen] = useState(false)
  const closeHelp = useCallback(() => setHelpOpen(false), [])
  return (
    <div className="min-h-screen bg-ground text-ink">
      <header className="sticky top-0 z-20 border-b border-line bg-surface">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2 sm:px-6">
          {backTo && (
            <Link aria-label={backLabel ?? t('focus.back')} className="inline-flex min-h-12 min-w-12 items-center justify-center gap-1.5 rounded-control border border-line-strong px-3 font-semibold text-ink hover:bg-ground sm:min-h-11" to={backTo}>
              <ArrowLeft aria-hidden="true" className="h-5 w-5" />
              <span className="hidden sm:inline">{t('focus.back')}</span>
            </Link>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-bold text-ink sm:text-xl">{title}</h1>
            {subtitle && <p className="truncate text-sm text-muted">{subtitle}</p>}
          </div>
          {aside}
          <button
            aria-expanded={helpOpen}
            aria-haspopup="dialog"
            aria-label={t('help.open')}
            className="inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center gap-1.5 rounded-control border border-line-strong px-3 font-semibold text-ink hover:bg-ground sm:min-h-11"
            onClick={() => setHelpOpen(true)}
            type="button"
          >
            <CircleHelp aria-hidden="true" className="h-5 w-5" />
            <span className="hidden sm:inline">{t('help.open')}</span>
          </button>
        </div>
      </header>
      {helpOpen && <HelpPanel onClose={closeHelp} />}
      <main className={`mx-auto max-w-7xl px-4 py-5 sm:px-6 ${actions ? 'pb-28' : ''}`}>{children}</main>
      {actions && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-end gap-2 px-4 py-3 sm:px-6">{actions}</div>
        </div>
      )}
    </div>
  )
}
