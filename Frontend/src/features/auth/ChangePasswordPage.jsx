import { Circle, CircleCheck } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'

import { changePassword } from '../../api/authApi'
import useAuth from '../../auth/useAuth'
import Alert from '../../shared/components/Alert'
import FormField from '../../shared/forms/FormField'
import { cardClass, inputClass, primaryButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import { getErrorMessage, getFieldErrors } from '../../shared/utils/apiError'
import useT from '../../shared/i18n/useT'
import useToast from '../../shared/toast/useToast'

const MIN_LENGTH = 10

/** The rules of a new password, checked while typing. The server checks all but the number again. */
const RULES = [
  { key: 'password.rule.length', met: ({ next }) => next.length >= MIN_LENGTH },
  { key: 'password.rule.number', met: ({ next }) => /\d/.test(next) },
  { key: 'password.rule.different', met: ({ current, next }) => next !== '' && next !== current },
]

/**
 * Change your password. `firstSignIn`: "Choose your own password" after signing in with a
 * one-time password from the Administrator (the only page such an account can open).
 */
export default function ChangePasswordPage({ firstSignIn = false }) {
  const { t } = useT()
  const { logout, passwordChanged, user } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [form, setForm] = useState({ current: '', next: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const update = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
  }
  const mismatch = form.confirm !== '' && form.confirm !== form.next
  const describe = (id) => ({ 'aria-describedby': `${id}-error`, 'aria-invalid': true })

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submitting) return
    const clientErrors = {}
    if (!RULES.every((rule) => rule.met(form))) clientErrors.next = t('password.fixRules')
    else if (form.next !== form.confirm) clientErrors.confirm = t('password.mismatch')
    setErrors(clientErrors)
    setFormError(null)
    if (Object.keys(clientErrors).length) {
      document.getElementById(clientErrors.next ? 'next' : 'confirm').focus()
      return
    }

    setSubmitting(true)
    try {
      const { data } = await changePassword(form.current, form.next)
      // Other devices are signed out; this one keeps going with the new token.
      if (passwordChanged?.(data)) {
        toast.show({ message: t(firstSignIn ? 'password.firstDone' : 'password.changed') })
        navigate('/dashboard', { replace: true })
        return
      }
      // An older server answered 204: every token, this one too, has stopped working.
      await logout({ callServer: false, notice: t('password.signInAgain') })
      navigate('/login', { replace: true })
    } catch (err) {
      const fields = getFieldErrors(err)
      setErrors({ next: fields.new_password, current: fields.current_password })
      setFormError(getErrorMessage(err))
      setSubmitting(false)
    }
  }

  if (firstSignIn && !user?.must_change_password && !submitting) return <Navigate replace to="/dashboard" />

  return (
    <section className={`${cardClass} w-full max-w-xl p-5 sm:p-8`}>
      <h1 className="text-2xl font-bold text-ink">{t(firstSignIn ? 'password.firstTitle' : 'header.changePassword')}</h1>
      <p className="mt-1 text-sm text-muted">{t(firstSignIn ? 'password.firstIntro' : 'password.intro')}</p>

      <form className="mt-6 space-y-4" noValidate onSubmit={handleSubmit}>
        {formError && <Alert>{formError}</Alert>}
        <FormField error={errors.current} htmlFor="current" label={t(firstSignIn ? 'password.given' : 'password.current')}>
          <input autoComplete="current-password" className={inputClass} id="current" {...(errors.current ? describe('current') : {})} onChange={update('current')} type="password" value={form.current} />
        </FormField>
        <FormField error={errors.next} htmlFor="next" label={t(firstSignIn ? 'password.own' : 'password.new')}>
          <input autoComplete="new-password" className={inputClass} id="next" {...(errors.next ? describe('next') : { 'aria-describedby': 'password-rules' })} onChange={update('next')} type="password" value={form.next} />
        </FormField>
        <ul aria-label={t('password.rules')} className="space-y-1.5 text-sm" id="password-rules">
          {RULES.map((rule) => {
            const met = rule.met(form)
            const Icon = met ? CircleCheck : Circle
            return (
              <li className={`flex items-center gap-2 ${met ? 'text-primary' : 'text-muted'}`} key={rule.key}>
                <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                {t(rule.key, { count: MIN_LENGTH })}
                <span className="sr-only">: {t(met ? 'password.met' : 'password.notMet')}</span>
              </li>
            )
          })}
        </ul>
        <FormField error={errors.confirm ?? (mismatch ? t('password.mismatch') : undefined)} htmlFor="confirm" label={t('password.again')}>
          <input autoComplete="new-password" className={inputClass} id="confirm" {...(errors.confirm || mismatch ? describe('confirm') : {})} onChange={update('confirm')} type="password" value={form.confirm} />
        </FormField>
        <div className="flex flex-wrap gap-3">
          <button className={primaryButtonClass} disabled={submitting || !form.current} type="submit">
            {submitting ? t('common.saving') : t(firstSignIn ? 'password.firstSave' : 'header.changePassword')}
          </button>
          {firstSignIn ? (
            <button className={secondaryButtonClass} onClick={() => logout()} type="button">{t('header.signOut')}</button>
          ) : (
            <Link className={secondaryButtonClass} to="/dashboard">{t('common.cancel')}</Link>
          )}
        </div>
      </form>
    </section>
  )
}
