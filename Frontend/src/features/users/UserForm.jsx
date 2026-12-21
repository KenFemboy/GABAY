import { useState } from 'react'

import { ALL_ROLES, ROLE_LABELS, ROLES } from '../../auth/roles'
import Alert from '../../shared/components/Alert'
import FormField from '../../shared/forms/FormField'
import { inputClass, primaryButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import useT from '../../shared/i18n/useT'
import { getErrorMessage, getFieldErrors } from '../../shared/utils/apiError'

/** The most common role first, the one with the most power last. */
const ROLE_ORDER = [ROLES.TEACHER, ROLES.SNED_COORDINATOR, ROLES.SCHOOL_HEAD, ROLES.SYSTEM_ADMIN]
  .filter((role) => ALL_ROLES.includes(role))

/**
 * Create mode (no `user`): name, email, role. GABAY makes a one-time password, unless the
 * Administrator chooses "Type a password instead".
 * Edit mode: name, email, role, status; "Set a new password" (`onNewPassword`) or a typed one.
 * `isSelf` locks role/status so admins cannot lock themselves out.
 */
export default function UserForm({ user, isSelf = false, onSubmit, onCancel, onNewPassword }) {
  const { t } = useT()
  const editing = Boolean(user)
  const [form, setForm] = useState({
    name: user?.name ?? '',
    email: user?.email ?? '',
    role: user?.role ?? 'teacher',
    status: user?.status ?? 'active',
    password: '',
  })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [typing, setTyping] = useState(false) // "Type a password instead"

  const update = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submitting) return
    setErrors({})
    setFormError(null)

    let payload
    if (editing) {
      payload = {}
      for (const key of ['name', 'email', 'role', 'status']) {
        if (form[key] !== user[key]) payload[key] = form[key]
      }
      if (typing && form.password) payload.password = form.password
      if (Object.keys(payload).length === 0) {
        onCancel()
        return
      }
    } else {
      payload = { name: form.name, email: form.email, role: form.role }
      if (typing) payload.password = form.password
    }

    setSubmitting(true)
    try {
      await onSubmit(payload)
    } catch (err) {
      setErrors(getFieldErrors(err))
      setFormError(getErrorMessage(err))
      setSubmitting(false)
    }
  }

  const id = (name) => `user-${user?.id ?? 'new'}-${name}`

  return (
    <form className="space-y-4" noValidate onSubmit={handleSubmit}>
      {formError && <Alert>{formError}</Alert>}
      <FormField error={errors.name} htmlFor={id('name')} label={t('users.fullName')}>
        <input autoComplete="off" className={inputClass} id={id('name')} onChange={update('name')} value={form.name} />
      </FormField>
      <FormField error={errors.email} htmlFor={id('email')} label={t('users.email')}>
        <input autoComplete="off" className={inputClass} id={id('email')} onChange={update('email')} type="email" value={form.email} />
      </FormField>

      <fieldset aria-describedby={isSelf || errors.role ? id('role-note') : undefined} disabled={isSelf}>
        <legend className="mb-2 text-sm font-medium text-body2">{t('users.whatDo')}</legend>
        <div className="space-y-2">
          {ROLE_ORDER.map((role) => {
            const selected = form.role === role
            return (
              <label className={`flex gap-3 rounded-control border p-3 ${isSelf ? 'bg-ground' : 'cursor-pointer'} ${selected ? 'border-primary bg-primary-wash ring-1 ring-primary' : 'border-line-strong'}`} key={role}>
                <input checked={selected} className="mt-0.5 h-5 w-5 shrink-0 accent-primary" name={id('role')} onChange={update('role')} type="radio" value={role} />
                <span>
                  <span className="block font-semibold text-ink">{ROLE_LABELS[role]}</span>
                  <span className="block text-sm text-muted">{t(`users.roleHelp.${role}`)}</span>
                </span>
              </label>
            )
          })}
        </div>
        {(isSelf || errors.role) && (
          <p className={`mt-1 text-sm ${errors.role ? 'text-danger-text' : 'text-muted'}`} id={id('role-note')}>{errors.role ?? t('users.ownRole')}</p>
        )}
      </fieldset>

      {editing && (
        <FormField error={errors.status} hint={isSelf ? t('users.ownStatus') : undefined} htmlFor={id('status')} label={t('users.status')}>
          <select className={inputClass} disabled={isSelf} id={id('status')} onChange={update('status')} value={form.status}>
            <option value="active">{t('users.status.active')}</option>
            <option value="inactive">{t('users.status.inactive')}</option>
          </select>
        </FormField>
      )}
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium text-body2">{t('users.password')}</legend>
        {!typing && (
          <p className="text-sm text-muted">{t(editing ? 'users.oneTime.editHelp' : 'users.oneTime.createHelp')}</p>
        )}
        {editing && !typing && (
          <button className={`${secondaryButtonClass} text-sm`} disabled={submitting} onClick={onNewPassword} type="button">
            {t('users.oneTime.make')}
          </button>
        )}
        {typing && (
          <FormField
            error={errors.password}
            hint={t(editing ? 'users.resetPasswordHelp' : 'users.passwordHelp')}
            htmlFor={id('password')}
            label={t(editing ? 'users.resetPassword' : 'users.typePassword')}
          >
            <input autoComplete="new-password" className={inputClass} id={id('password')} onChange={update('password')} type="password" value={form.password} />
          </FormField>
        )}
        <button
          className="block min-h-11 text-sm font-semibold text-primary hover:underline"
          onClick={() => { setTyping((v) => !v); setForm((f) => ({ ...f, password: '' })) }}
          type="button"
        >
          {t(typing ? 'users.oneTime.letGabay' : 'users.oneTime.type')}
        </button>
      </fieldset>

      <div className="flex flex-wrap gap-3">
        <button className={primaryButtonClass} disabled={submitting} type="submit">
          {t(submitting ? 'users.saving' : editing ? 'users.save' : 'users.create')}
        </button>
        <button className={secondaryButtonClass} disabled={submitting} onClick={onCancel} type="button">{t('users.cancel')}</button>
      </div>
    </form>
  )
}
