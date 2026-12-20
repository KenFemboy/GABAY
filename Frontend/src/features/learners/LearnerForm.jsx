import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { listSchoolYears } from '../../api/schoolYearApi'

import Alert from '../../shared/components/Alert'
import FormField from '../../shared/forms/FormField'
import { inputClass, primaryButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import useT from '../../shared/i18n/useT'
import { getErrorCode, getErrorMessage, getFieldErrors } from '../../shared/utils/apiError'
import { currentSchoolYear, GRADE_LEVELS, SEX_OPTIONS, STATUS_OPTIONS } from './constants'
import TeacherPicker from './TeacherPicker'

const FIELDS = [
  'learner_code',
  'first_name',
  'middle_name',
  'last_name',
  'birth_date',
  'sex',
  'grade_level',
  'section',
  'school_year',
  'status',
]

const today = () => new Date().toISOString().slice(0, 10)

/**
 * Create mode (no `learner`) or edit mode. In edit mode only changed fields are
 * sent; status can only be changed when editing (learners are never deleted).
 * Create mode also picks teachers: onSubmit(payload, teachers).
 */
export default function LearnerForm({ learner, onSubmit, onCancel }) {
  const { t } = useT()
  const editing = Boolean(learner)
  const [form, setForm] = useState(() =>
    Object.fromEntries(
      FIELDS.map((key) => {
        const defaults = { school_year: currentSchoolYear(), status: 'active' }
        return [key, learner?.[key] ?? defaults[key] ?? '']
      }),
    ),
  )
  const [errors, setErrors] = useState({})
  const [teachers, setTeachers] = useState([])
  // New learners start in the school year the Administrator set as current (the date guess is only a fallback).
  useEffect(() => {
    if (editing) return undefined
    let active = true
    const guess = currentSchoolYear()
    listSchoolYears()
      .then(({ data }) => {
        if (active && data?.current) setForm((f) => (f.school_year === guess ? { ...f, school_year: data.current } : f))
      })
      .catch(() => {})
    return () => { active = false }
  }, [editing])
  const [formError, setFormError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const update = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }))
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== field)))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submitting) return
    setErrors({})
    setFormError(null)

    // Blank middle name means "none".
    const values = { ...form, middle_name: form.middle_name.trim() || null }

    let payload
    if (editing) {
      payload = {}
      for (const key of FIELDS) {
        if (values[key] !== (learner[key] ?? null)) payload[key] = values[key]
      }
      if (Object.keys(payload).length === 0) {
        onCancel()
        return
      }
    } else {
      payload = Object.fromEntries(FIELDS.filter((k) => k !== 'status').map((k) => [k, values[k]]))
      // Let the backend report empty required fields with its own message.
      for (const key of Object.keys(payload)) {
        if (payload[key] === '') delete payload[key]
      }
    }

    setSubmitting(true)
    try {
      await onSubmit(payload, teachers)
    } catch (err) {
      const fields = getFieldErrors(err)
      const owner = err?.response?.data?.error?.learner
      if (getErrorCode(err) === 'learner_code_taken' && owner) {
        fields.learner_code = (
          <>
            {t('learnerForm.codeTaken', { code: payload.learner_code, name: owner.name })}{' '}
            <Link className="font-semibold underline" to={`/learners/${owner.id}`}>{t('learnerForm.openProfile')}</Link>
          </>
        )
      }
      setErrors(fields)
      const first = FIELDS.find((key) => fields[key])
      setFormError(first ? null : getErrorMessage(err)) // a field error is shown at the field
      document.getElementById(id(first))?.focus()
      setSubmitting(false)
    }
  }

  const id = (name) => `learner-${learner?.id ?? 'new'}-${name}`
  const fieldClass = (name) => `${inputClass} ${errors[name] ? 'border-danger!' : ''}`
  const toFix = FIELDS.filter((key) => errors[key]).length

  const text = (name, label, props = {}) => (
    <FormField error={errors[name]} hint={props.hint} htmlFor={id(name)} label={label}>
      <input
        aria-describedby={errors[name] ? `${id(name)}-error` : undefined}
        aria-invalid={errors[name] ? true : undefined}
        autoComplete="off"
        className={fieldClass(name)}
        id={id(name)}
        onChange={update(name)}
        value={form[name]}
        {...props.input}
      />
    </FormField>
  )

  const select = (name, label, options, placeholder) => (
    <FormField error={errors[name]} htmlFor={id(name)} label={label}>
      <select aria-describedby={errors[name] ? `${id(name)}-error` : undefined} aria-invalid={errors[name] ? true : undefined} className={fieldClass(name)} id={id(name)} onChange={update(name)} value={form[name]}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FormField>
  )

  return (
    <form className="space-y-6" noValidate onSubmit={handleSubmit}>
      {formError && <Alert>{formError}</Alert>}
      <section aria-labelledby={id('about')}>
        <h2 className="mb-3 text-lg font-semibold text-ink" id={id('about')}>{t('learnerForm.about')}</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {text('first_name', 'First name')}
          {text('middle_name', 'Middle name (optional)')}
          {text('last_name', 'Last name')}
          {text('learner_code', 'Learner code', { hint: 'Letters, digits and dashes. Must be unique.' })}
          {text('birth_date', 'Birth date', { input: { type: 'date', max: today() } })}
          {select('sex', 'Sex', SEX_OPTIONS, 'Select sex')}
        </div>
      </section>
      <section aria-labelledby={id('school')} className="border-t border-line-soft pt-5">
        <h2 className="mb-3 text-lg font-semibold text-ink" id={id('school')}>{t('learnerForm.school')}</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {select('grade_level', 'Grade level', GRADE_LEVELS, 'Select grade')}
          {text('section', 'Section')}
          {text('school_year', 'School year', { hint: 'For example 2025-2026.' })}
          {editing && select('status', 'Status', STATUS_OPTIONS)}
        </div>
        {!editing && <TeacherPicker chosen={teachers} id={id('teacher')} onChange={setTeachers} />}
      </section>
      {editing && form.status !== 'active' && form.status !== learner.status && (
        <Alert tone="info">
          Learner records are never deleted. Changing the status keeps all history and hides the
          learner from &ldquo;Active&rdquo; lists.
        </Alert>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft pt-5">
        <p aria-live="polite" className="text-sm text-danger-text">{toFix > 0 && t('learnerForm.toFix', { count: toFix })}</p>
        <div className="flex gap-3">
          <button className={secondaryButtonClass} disabled={submitting} onClick={onCancel} type="button">
            {t('common.cancel')}
          </button>
          <button className={primaryButtonClass} disabled={submitting} type="submit">
            {submitting ? t('common.saving') : editing ? 'Save changes' : t('learnerForm.save')}
          </button>
        </div>
      </div>
    </form>
  )
}
