import { NavLink } from 'react-router-dom'

import { navItemsFor } from '../../app/navigation'
import useT from '../i18n/useT'

/** Phone-only bar with the role's main shortcuts (the full list is in the Menu). */
export default function MobileBottomNav({ role }) {
  const { t } = useT()
  const items = navItemsFor(role).filter((item) => item.mobile).slice(0, 4)
  if (items.length < 2) return null
  return (
    <nav aria-label={t('shell.shortcuts')} className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="flex">
        {items.map(({ to, labelKey, icon: Icon }) => (
          <li className="flex-1" key={to}>
            <NavLink
              className={({ isActive }) => `flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-xs font-semibold ${isActive ? 'text-primary' : 'text-muted'}`}
              end={to === '/dashboard'}
              to={to}
            >
              <Icon aria-hidden="true" className="h-5 w-5" />
              <span className="truncate">{t(labelKey)}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
