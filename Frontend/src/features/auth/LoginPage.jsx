import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'

import { savesByItself } from '../../auth/session'
import useAuth from '../../auth/useAuth'
import Alert from '../../shared/components/Alert'
import FormField from '../../shared/forms/FormField'
import { cardClass, inputClass, primaryButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import { getErrorMessage } from '../../shared/utils/apiError'
import useT from '../../shared/i18n/useT'

export default function LoginPage() {
  const { t } = useT()
  const { user, login, notice, expired } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from
  const redirectTo = from ? `${from.pathname}${from.search ?? ''}` : '/dashboard'
  const message = expired ? t(savesByItself(from?.pathname) ? 'login.expiredSaved' : 'login.expired') : notice

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  if (user) return <Navigate replace to={redirectTo} />

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submitting) return
    setError(null)
    setSubmitting(true)
    try {
      await login(email, password)
      navigate(redirectTo, { replace: true })
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to sign in.'))
      setSubmitting(false)
    }
  }

  return (
    <section className={`${cardClass} w-full max-w-md p-5 sm:p-8`}>
      <h1 className="text-2xl font-bold text-ink">{t('login.title')}</h1>
      <p className="mt-1 text-sm text-muted">{t('login.intro')}</p>

      <form className="mt-6 space-y-4" noValidate onSubmit={handleSubmit}>
        {message && !error && <Alert tone="info">{message}</Alert>}
        {error && <Alert>{error}</Alert>}

        <FormField htmlFor="email" label={t('login.email')}>
          <input
            autoComplete="username"
            autoFocus
            className={inputClass}
            id="email"
            onChange={(e) => setEmail(e.target.value)}
            required
            type="email"
            value={email}
          />
        </FormField>

        <FormField htmlFor="password" label={t('login.password')}>
          <div className="mt-1 flex gap-2">
            <input
              autoComplete="current-password"
              className={`${inputClass} mt-0!`}
              id="password"
              onChange={(e) => setPassword(e.target.value)}
              required
              type={showPassword ? 'text' : 'password'}
              value={password}
            />
            <button aria-label={t(showPassword ? 'login.hidePassword' : 'login.showPassword')} className={`${secondaryButtonClass} shrink-0`} onClick={() => setShowPassword((v) => !v)} type="button">
              {t(showPassword ? 'login.hide' : 'login.show')}
            </button>
          </div>
        </FormField>

        <button
          className={`w-full ${primaryButtonClass}`}
          disabled={submitting || !email || !password}
          type="submit"
        >
          {submitting ? t('login.signingIn') : t('login.signIn')}
        </button>
      </form>
      <p className="mt-5 text-sm text-muted">{t('login.help')}</p>
    </section>
  )
}
