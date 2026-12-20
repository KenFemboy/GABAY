import { Check } from 'lucide-react'
import { Outlet } from 'react-router-dom'

import LanguageToggle from '../shared/components/LanguageToggle'
import useT from '../shared/i18n/useT'

function Brand({ className = '' }) {
  return (
    <p className={`flex items-center gap-3 text-xl font-bold ${className}`}>
      <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface text-xl text-primary">G</span>
      GABAY
    </p>
  )
}

/** Sign-in pages: what GABAY does on the left (wide screens), the form on the right. */
export default function AuthLayout() {
  const { t } = useT()
  return (
    <div className="flex min-h-screen flex-col bg-ground text-ink lg:flex-row">
      <section className="bg-primary text-white lg:flex lg:flex-1 lg:flex-col lg:justify-center lg:gap-7 lg:p-14">
        <Brand className="px-4 py-3 sm:px-6 lg:p-0" />
        <p className="hidden max-w-md text-4xl leading-tight font-bold lg:block">{t('login.promise')}</p>
        <ul className="hidden max-w-md space-y-3.5 text-lg lg:block">
          {['first', 'quick', 'decide'].map((key) => (
            <li className="flex gap-3" key={key}>
              <Check aria-hidden="true" className="mt-1 h-5 w-5 shrink-0" />
              {t(`login.promise.${key}`)}
            </li>
          ))}
        </ul>
        <p className="hidden max-w-md text-sm lg:block">{t('login.accounts')}</p>
      </section>
      <main className="flex flex-1 flex-col items-center gap-4 p-4 sm:p-6">
        <LanguageToggle className="self-end" />
        <div className="flex w-full flex-1 items-start justify-center lg:items-center">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
