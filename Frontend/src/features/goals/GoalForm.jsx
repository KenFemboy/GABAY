import { useState } from 'react'

import Alert from '../../shared/components/Alert'
import FormField from '../../shared/forms/FormField'
import { inputClass, primaryButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import useT from '../../shared/i18n/useT'
import { getErrorMessage } from '../../shared/utils/apiError'
import { GRADE_BANDS, MEASUREMENT_METHODS, measurabilityHints, TARGET_UNITS } from './constants'
import { composeGoal, goalPieces, missingParts, PARTS } from './writeGoal'

const EMPTY = {
  domain_id: '',
  skill_id: '',
  statement: '',
  measurement_method: 'percent_accuracy',
  target_value: '',
  target_unit: 'percent',
  criterion: '',
  grade_band: 'any',
  change_note: '',
}
/** Needed before a new goal can be sent, with the field to go to. (Editing uses the browser's own check.) */
const REQUIRED = { domain_id: 'g-domain', skill_id: 'g-skill', target_value: 'g-target' }
const EMPTY_PARTS = Object.fromEntries(PARTS.map((part) => [part, '']))

function fromGoal(goal) {
  if (!goal) return EMPTY
  const v = goal.current_version
  return {
    domain_id: String(v.domain.id),
    skill_id: String(v.skill.id),
    statement: v.statement,
    measurement_method: v.measurement_method,
    target_value: String(v.target_value),
    target_unit: v.target_unit,
    criterion: v.criterion ?? '',
    grade_band: v.grade_band,
    change_note: '',
  }
}

/**
 * Write or edit a goal. A new goal is written in four parts that become one sentence; `goal` (the
 * goal detail) is edited as one sentence, because older wording cannot be split into parts reliably.
 */
export default function GoalForm({ goal, taxonomy, onCancel, onSubmit }) {
  const { t } = useT()
  const [form, setForm] = useState(() => fromGoal(goal))
  const [parts, setParts] = useState(EMPTY_PARTS)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})

  const domains = taxonomy.filter((d) => d.is_active || String(d.id) === form.domain_id)
  const domain = taxonomy.find((d) => String(d.id) === form.domain_id)
  const skills = (domain?.skills ?? []).filter((s) => s.is_active || String(s.id) === form.skill_id)
  const missing = goal ? [] : missingParts(parts)
  const statement = goal ? form.statement : composeGoal(parts)
  const hints = missing.length === 0 ? measurabilityHints(statement, { numberOnly: !goal }) : []
  const inUse = goal?.in_use

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const setPart = (part) => (e) => {
    setParts((p) => ({ ...p, [part]: e.target.value }))
    setFieldErrors((errors) => ({ ...errors, [part]: undefined }))
  }

  const submit = async (e) => {
    e.preventDefault()
    setError(null)
    const empty = goal ? [] : [...missing, ...Object.keys(REQUIRED).filter((key) => !form[key])]
    if (empty.length > 0) {
      setFieldErrors(Object.fromEntries(empty.map((key) => [key, t('goals.partMissing')])))
      document.getElementById(REQUIRED[empty[0]] ?? `g-part-${empty[0]}`)?.focus()
      return
    }
    setFieldErrors({})
    setSaving(true)
    const payload = {
      domain_id: Number(form.domain_id),
      skill_id: Number(form.skill_id),
      statement,
      measurement_method: form.measurement_method,
      target_value: Number(form.target_value),
      target_unit: form.target_unit,
      criterion: form.criterion || null,
      grade_band: form.grade_band,
      change_note: form.change_note || null,
    }
    try {
      await onSubmit(payload)
    } catch (err) {
      const details = err?.response?.data?.error?.details ?? []
      setFieldErrors(Object.fromEntries(details.map((d) => [d.field, d.message])))
      setError(getErrorMessage(err))
      setSaving(false)
    }
  }

  return (
    <form className="@container space-y-4" noValidate={!goal} onSubmit={submit}>
      {inUse && (
        <Alert tone="info">
          This goal is used (for example in an IEP). Saving changes creates version {goal.current_version.version_number + 1};
          places that use version {goal.current_version.version_number} keep the old wording.
        </Alert>
      )}

      {goal ? (
        <FormField
          error={fieldErrors.statement}
          hint="Condition + behavior + criterion, e.g. “Given 20 CVC words, the learner will decode them with 80% accuracy in 3 consecutive probes.”"
          htmlFor="g-statement"
          label="Goal statement"
        >
          <textarea className={`${inputClass} field-sizing-content min-h-24!`} id="g-statement" maxLength={2000} onChange={set('statement')} required value={form.statement} />
        </FormField>
      ) : (
        <>
          {PARTS.map((part) => (
            <FormField error={fieldErrors[part]} htmlFor={`g-part-${part}`} key={part} label={t(`goals.part.${part}`)}>
              <input
                aria-describedby={fieldErrors[part] ? `g-part-${part}-error` : undefined}
                aria-invalid={fieldErrors[part] ? true : undefined}
                className={inputClass}
                id={`g-part-${part}`}
                maxLength={450}
                onChange={setPart(part)}
                placeholder={t(`goals.partHint.${part}`)}
                value={parts[part]}
              />
            </FormField>
          ))}
          <div className="rounded-control border border-line bg-ground p-3">
            <p className="text-sm font-semibold text-muted">{t('goals.preview')}</p>
            <p aria-live="polite" className="mt-1 text-ink">
              {goalPieces(parts, Object.fromEntries(PARTS.map((part) => [part, t(`goals.gap.${part}`)]))).map((piece, i) => (
                piece.missing
                  ? <mark className="rounded bg-amber-tint px-1 font-semibold text-amber-text" key={i}>{piece.text}</mark>
                  : <span key={i}>{piece.text}</span>
              ))}
            </p>
            {fieldErrors.statement && <p className="mt-1 text-sm text-danger-text">{fieldErrors.statement}</p>}
          </div>
        </>
      )}
      {hints.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-5 text-sm text-amber-text">
          {hints.map((h) => <li key={h}>{h}</li>)}
        </ul>
      )}

      <div className="grid gap-4 @lg:grid-cols-2">
        <FormField error={fieldErrors.domain_id} htmlFor="g-domain" label={t('goals.area')}>
          <select
            className={inputClass}
            id="g-domain"
            onChange={(e) => setForm((f) => ({ ...f, domain_id: e.target.value, skill_id: '' }))}
            required
            value={form.domain_id}
          >
            <option value="">{t('goals.chooseArea')}</option>
            {domains.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </FormField>
        <FormField error={fieldErrors.skill_id} htmlFor="g-skill" label={t('goals.skill')}>
          <select className={inputClass} disabled={!domain} id="g-skill" onChange={set('skill_id')} required value={form.skill_id}>
            <option value="">{t(domain ? 'goals.chooseSkill' : 'goals.pickArea')}</option>
            {skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </FormField>
        <FormField error={fieldErrors.measurement_method} htmlFor="g-method" label={t('goals.measuredBy')}>
          <select className={inputClass} id="g-method" onChange={set('measurement_method')} value={form.measurement_method}>
            {MEASUREMENT_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </FormField>
        <FormField error={fieldErrors.grade_band} htmlFor="g-band" label={t('goals.gradeBand')}>
          <select className={inputClass} id="g-band" onChange={set('grade_band')} value={form.grade_band}>
            {GRADE_BANDS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
          </select>
        </FormField>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <FormField error={fieldErrors.target_value} hint={t('goals.targetHint')} htmlFor="g-target" label={t('goals.target')}>
          <input className={inputClass} id="g-target" min="0" onChange={set('target_value')} required step="any" type="number" value={form.target_value} />
        </FormField>
        <FormField error={fieldErrors.target_unit} htmlFor="g-unit" label={t('goals.unit')}>
          <select className={inputClass} id="g-unit" onChange={set('target_unit')} value={form.target_unit}>
            {TARGET_UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
          </select>
        </FormField>
      </div>
      <FormField error={fieldErrors.criterion} hint={t('goals.targetNoteHint')} htmlFor="g-criterion" label={t('goals.targetNote')}>
        <input className={inputClass} id="g-criterion" maxLength={300} onChange={set('criterion')} value={form.criterion} />
      </FormField>
      {goal && (
        <FormField error={fieldErrors.change_note} htmlFor="g-note" label="Change note (optional)">
          <input className={inputClass} id="g-note" maxLength={300} onChange={set('change_note')} placeholder="Why is this goal changing?" value={form.change_note} />
        </FormField>
      )}

      {error && <Alert>{error}</Alert>}
      <div className="flex flex-wrap gap-3">
        <button className={primaryButtonClass} disabled={saving} type="submit">{t(saving ? 'goals.saving' : goal ? 'goals.saveChanges' : 'goals.send')}</button>
        <button className={secondaryButtonClass} onClick={onCancel} type="button">{t('goals.cancel')}</button>
      </div>
      {!goal && <p className="text-sm text-muted">{t('goals.sendNote')}</p>}
    </form>
  )
}
