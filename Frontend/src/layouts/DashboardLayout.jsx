import { useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'

import { getHealth } from '../api/systemApi'
import { NAV_ITEMS } from '../app/navigation'
import { ROLE_LABELS } from '../auth/roles'
import useAuth from '../auth/useAuth'
import { LANGUAGES } from '../i18n/translate'
import useT from '../i18n/useT'

const navLinkClass = ({ isActive }) =>
  `flex min-h-11 items-center rounded-lg px-3 py-2 ${isActive ? 'bg-slate-700 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`

function LanguageToggle() {
  const { lang, setLang, t } = useT()
  return (
    <div aria-label={t('lang.label')} className="flex rounded-lg border border-control-border" role="group">
      {LANGUAGES.map((code) => (
        <button
          aria-pressed={lang === code}
          className={`min-h-11 min-w-11 px-3 text-sm font-medium first:rounded-l-lg last:rounded-r-lg ${lang === code ? 'bg-primary text-on-primary' : 'bg-surface text-ink hover:bg-canvas'}`}
          key={code}
          lang={code}
          onClick={() => setLang(code)}
          type="button"
        >
          {t(`lang.${code}`)}
        </button>
      ))}
    </div>
  )
}

export default function DashboardLayout() {
  const { user, logout } = useAuth()
  const { t } = useT()
  const navigate = useNavigate()
  const [apiStatus, setApiStatus] = useState('checking')

  useEffect(() => {
    let active = true
    getHealth()
      .then(({ data }) => {
        if (active) setApiStatus(data.status === 'ok' ? 'connected' : 'degraded')
      })
      .catch(() => {
        if (active) setApiStatus('unavailable')
      })
    return () => {
      active = false
    }
  }, [])

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  const items = NAV_ITEMS.filter((item) => item.roles.includes(user.role))

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      <aside className="hidden w-64 flex-col bg-slate-900 p-6 text-white md:flex">
        <div className="text-2xl font-bold">GABAY</div>
        <nav aria-label="Main" className="mt-8 space-y-1">
          {items.map((item) => (
            <NavLink className={navLinkClass} end={item.to === '/dashboard'} key={item.to} to={item.to}>
              {t(item.labelKey)}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto pt-6 text-xs text-slate-400">{t(`api.${apiStatus}`)}</div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="border-b border-line bg-surface px-4 py-3 md:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3 md:justify-end md:gap-6">
            <span className="text-xl font-bold md:hidden">GABAY</span>
            <LanguageToggle />
            <div className="text-right">
              <div className="font-medium">{user.name}</div>
              <div className="text-xs text-muted">{ROLE_LABELS[user.role] ?? user.role}</div>
            </div>
            <NavLink className="inline-flex min-h-11 items-center text-sm text-muted hover:text-primary" to="/account/password">
              {t('header.changePassword')}
            </NavLink>
            <button className="inline-flex min-h-11 items-center text-sm font-medium text-muted hover:text-error-fg" onClick={handleLogout} type="button">
              {t('header.signOut')}
            </button>
          </div>
          {/* Phone: the sidebar becomes a scrollable row of links. */}
          <nav aria-label="Main" className="-mx-1 mt-2 flex gap-1 overflow-x-auto md:hidden">
            {items.map((item) => (
              <NavLink
                className={({ isActive }) => `inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm ${isActive ? 'bg-primary text-on-primary' : 'text-ink hover:bg-canvas'}`}
                end={item.to === '/dashboard'}
                key={item.to}
                to={item.to}
              >
                {t(item.labelKey)}
              </NavLink>
            ))}
          </nav>
        </header>
        <main className="p-4 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
