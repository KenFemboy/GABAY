import { useState } from 'react'

import { createAssessment } from '../../api/assessmentApi'
import Alert from '../../shared/components/Alert'
import FormField from '../../shared/forms/FormField'
import { inputClass, primaryButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import useT from '../../shared/i18n/useT'
import { getErrorMessage, getFieldErrors } from '../../shared/utils/apiError'
import { sendPages } from './pages'
import PagesField from './PagesField'

// The user's own date: toISOString() alone gives the UTC date, which is yesterday here until 8:00 in the morning.
const today = () => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
const TYPES = ['informal', 'formal']
const FIELD_IDS = { assessment_type: 'assessment-type-informal', assessment_date: 'assessment-date', assessor: 'assessment-assessor', notes: 'assessment-notes' }
const focusFirst = (errors) => document.getElementById(FIELD_IDS[Object.keys(FIELD_IDS).find((key) => errors[key])])?.focus()

/** Details and pages of a new report on one screen. onSaved() runs once the pages are uploaded. */
export default function AssessmentForm({ learnerId, onSaved, onCancel }) {
  const { t } = useT()
  const [form, setForm] = useState({ assessment_type: '', assessment_date: today(), assessor: '', notes: '' })
  const [pages, setPages] = useState([])
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [progress, setProgress] = useState(null)
  // Set once the details are saved, so trying the pages again never makes a second report.
  const [savedId, setSavedId] = useState(null)
  const locked = saving || savedId !== null

  const update = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (saving) return
    setFormError(null)
    // Checked here so a report is never saved without its pages.
    const missing = {}
    if (!form.assessment_type) missing.assessment_type = t('addReport.needType')
    if (!form.assessment_date) missing.assessment_date = t('addReport.needDate')
    if (!form.assessor.trim()) missing.assessor = t('addReport.needAssessor')
    if (pages.length === 0) missing.pages = t('addReport.needPages')
    setErrors(missing)
    if (Object.keys(missing).length > 0) {
      focusFirst(missing)
      return
    }

    setSaving(true)
    let id = savedId
    try {
      if (id === null) {
        const { data } = await createAssessment({ learner_id: learnerId, ...form, notes: form.notes.trim() || null })
        id = data.id
        setSavedId(id)
      }
      setProgress(0)
      await sendPages(id, pages, setProgress)
    } catch (err) {
      const fields = getFieldErrors(err)
      setErrors(fields)
      setFormError(id === null ? getErrorMessage(err) : t('addReport.pagesFailed', { reason: getErrorMessage(err) }))
      setSaving(false)
      setProgress(null)
      return
    }
    onSaved()
  }

  const control = (name) => ({
    id: FIELD_IDS[name], value: form[name], onChange: update(name), disabled: locked, className: inputClass,
    ...(errors[name] ? { 'aria-describedby': `${FIELD_IDS[name]}-error`, 'aria-invalid': true } : {}),
  })
  const field = (name, label, input) => <FormField error={errors[name]} htmlFor={FIELD_IDS[name]} label={label}>{input}</FormField>

  return (
    <form className="space-y-6" noValidate onSubmit={handleSubmit}>
      <fieldset aria-describedby={errors.assessment_type ? 'assessment-type-error' : undefined} disabled={locked}>
        <legend className="mb-2 font-semibold text-ink">{t('addReport.type')}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {TYPES.map((type) => {
            const selected = form.assessment_type === type
            return (
              <label className={`flex cursor-pointer gap-3 rounded-card border p-4 ${selected ? 'border-primary bg-primary-wash ring-1 ring-primary' : 'border-line-strong hover:bg-ground'}`} key={type}>
                <input checked={selected} className="mt-0.5 h-5 w-5 shrink-0 accent-primary" id={`assessment-type-${type}`} name="assessment-type" onChange={update('assessment_type')} type="radio" value={type} />
                <span>
                  <span className="block font-semibold text-ink">{t(`addReport.${type}`)}</span>
                  <span className="mt-0.5 block text-sm text-muted">{t(`addReport.${type}Help`)}</span>
                </span>
              </label>
            )
          })}
        </div>
        {errors.assessment_type && <p className="mt-1 text-sm text-danger-text" id="assessment-type-error">{errors.assessment_type}</p>}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        {field('assessment_date', t('addReport.date'), <input {...control('assessment_date')} max={today()} type="date" />)}
        {field('assessor', t('addReport.assessor'), <input {...control('assessor')} autoComplete="off" placeholder={t('addReport.assessorExample')} />)}
      </div>
      {field('notes', t('addReport.notes'), <textarea {...control('notes')} maxLength={5000} placeholder={t('addReport.notesExample')} rows={2} />)}

      <section aria-labelledby="report-pages">
        <h2 className="mb-2 font-semibold text-ink" id="report-pages">{t('pages.title')}</h2>
        <PagesField
          error={errors.pages}
          onChange={setPages}
          onError={(message) => setErrors((current) => ({ ...current, pages: message }))}
          pages={pages}
          progress={progress}
        />
      </section>

      {formError && <Alert>{formError}</Alert>}
      <div className="flex flex-col-reverse gap-3 border-t border-line-soft pt-5 sm:flex-row sm:justify-end">
        <button className={secondaryButtonClass} disabled={saving} onClick={onCancel} type="button">{t('common.cancel')}</button>
        <button className={primaryButtonClass} disabled={saving} type="submit">
          {saving ? t('pages.uploading') : savedId !== null ? t('addReport.retry') : t('addReport.save')}
        </button>
      </div>
    </form>
  )
}
