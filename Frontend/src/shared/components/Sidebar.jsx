import { CircleHelp, KeyRound, LogOut, Menu, X } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'

import { navItemsFor } from '../../app/navigation'
import HelpPanel from '../../features/help/HelpPanel'
import NotificationBell from '../../features/notifications/NotificationBell'
import { ROLE_LABELS } from '../../auth/roles'
import useT from '../i18n/useT'
import LanguageToggle from './LanguageToggle'

const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('')

const linkClass = ({ isActive }) =>
  `flex min-h-12 items-center gap-3 rounded-control px-3 font-medium sm:min-h-11 ${isActive ? 'bg-primary-tint text-primary-dark' : 'text-body2 hover:bg-ground hover:text-ink'}`

/**
 * Role-aware navigation, logo, EN/FIL toggle and user chip.
 * Wide screens: a fixed left column. Narrow screens: a top bar above the content with a Menu
 * button that opens the same navigation (one "Main" nav element, never duplicated).
 */
export default function Sidebar({ user, apiStatus, onSignOut }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const items = navItemsFor(user.role)
  const closeHelp = useCallback(() => setHelpOpen(false), [])

  return (
    <aside className="border-b border-line bg-surface md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:border-r md:border-b-0">
      <div className="flex items-center justify-between gap-3 px-4 py-3 md:px-5 md:pt-6">
        <Link aria-label={t('shell.home')} className="flex min-h-11 items-center gap-2 text-xl font-bold text-ink" to="/dashboard">
          <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-control bg-primary text-base text-white">G</span>
          GABAY
        </Link>
        <div className="flex items-center gap-2 md:hidden">
          <NotificationBell compact />
          <button
            aria-controls="main-nav"
            aria-expanded={open}
            aria-label={open ? t('shell.closeMenu') : t('shell.openMenu')}
            className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-control border border-line-strong text-ink md:hidden"
            onClick={() => setOpen((v) => !v)}
            type="button"
          >
            {open ? <X aria-hidden="true" className="h-5 w-5" /> : <Menu aria-hidden="true" className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* On a short window the column scrolls, so Sign out stays reachable below Notifications and Help. */}
      <div className={`${open ? 'flex' : 'hidden'} flex-1 flex-col gap-4 px-4 pb-4 md:flex md:min-h-0 md:overflow-y-auto md:px-5 md:pb-6`} id="main-nav">
        <nav aria-label="Main">
          <ul className="space-y-1">
            {items.map(({ to, labelKey, icon: Icon }) => (
              <li key={to}>
                <NavLink className={linkClass} end={to === '/dashboard'} onClick={() => setOpen(false)} to={to}>
                  <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />
                  {t(labelKey)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mt-auto space-y-3 border-t border-line-soft pt-4">
          <NotificationBell className="max-md:hidden" />
          <button
            aria-expanded={helpOpen}
            aria-haspopup="dialog"
            className="flex min-h-11 w-full items-center gap-3 rounded-control px-3 font-medium text-body2 hover:bg-ground hover:text-ink"
            onClick={() => { setOpen(false); setHelpOpen(true) }}
            type="button"
          >
            <CircleHelp aria-hidden="true" className="h-5 w-5 shrink-0" />{t('help.open')}
          </button>
          <LanguageToggle />
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-tint font-semibold text-primary-dark">
              {initials(user.name)}
            </span>
            <div className="min-w-0">
              <div className="truncate font-semibold text-ink">{user.name}</div>
              <div className="truncate text-sm text-muted">{ROLE_LABELS[user.role] ?? user.role}</div>
            </div>
          </div>
          <div className="flex flex-wrap gap-1">
            <NavLink className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 text-sm text-body2 hover:bg-ground" onClick={() => setOpen(false)} to="/account/password">
              <KeyRound aria-hidden="true" className="h-4 w-4" />{t('header.changePassword')}
            </NavLink>
            <button className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 text-sm text-body2 hover:bg-danger-tint hover:text-danger-text" onClick={onSignOut} type="button">
              <LogOut aria-hidden="true" className="h-4 w-4" />{t('header.signOut')}
            </button>
          </div>
          {apiStatus && <p className="text-xs text-muted">{t(`api.${apiStatus}`)}</p>}
        </div>
      </div>
      {helpOpen && <HelpPanel onClose={closeHelp} />}
    </aside>
  )
}
