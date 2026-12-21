import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { listSchoolYears, previewRollover, runRollover } from '../../api/schoolYearApi'
import useConfirm from '../../shared/hooks/useConfirm'
import useT from '../../shared/i18n/useT'
import Alert from '../../shared/components/Alert'
import { inputClass, primaryButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import { getErrorMessage } from '../../shared/utils/apiError'
import { GRADE_LABELS, GRADE_LEVELS } from '../learners/constants'

const GRADUATE = 'graduate'

/** "Start the new school year": preview who moves where, adjust, confirm (one transaction). */
export default function RolloverPage() {
  const { t } = useT()
  const [confirm, confirmDialog] = useConfirm()
  const [params, setParams] = useSearchParams()
  const [years, setYears] = useState(null)
  const [preview, setPreview] = useState({ key: null, data: null, error: null })
  const [choices, setChoices] = useState({}) // learner_id -> { include, grade }
  const [copyAssignments, setCopyAssignments] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)

  useEffect(() => {
    listSchoolYears().then(({ data }) => setYears(data)).catch((err) => setError(getErrorMessage(err)))
  }, [])

  const targets = useMemo(() => (years ? years.items.filter((y) => y.name > years.current) : []), [years])
  const toId = params.get('to') ?? (targets.length ? String(targets[targets.length - 1].id) : null)

  useEffect(() => {
    if (!toId) return undefined
    let active = true
    previewRollover(toId)
      .then(({ data }) => { if (active) { setPreview({ key: toId, data, error: null }); setChoices({}) } })
      .catch((err) => { if (active) setPreview({ key: toId, data: null, error: getErrorMessage(err) }) })
    return () => { active = false }
  }, [toId])

  if (!years && !error) return <p className="text-muted">{t('common.loading')}</p>
  const data = preview.key === toId ? preview.data : null
  const choiceFor = (row) => choices[row.learner_id] ?? { include: true, grade: row.proposed_grade ?? GRADUATE }
  const setChoice = (row, patch) => setChoices((c) => ({ ...c, [row.learner_id]: { ...choiceFor(row), ...patch } }))
  const rows = data?.learners ?? []
  const counts = rows.reduce((acc, row) => {
    const c = choiceFor(row)
    if (!c.include) acc.skip += 1
    else if (c.grade === GRADUATE) acc.graduate += 1
    else acc.move += 1
    return acc
  }, { move: 0, graduate: 0, skip: 0 })

  const submit = async () => {
    if (!(await confirm({ title: t('roll.confirmTitle', { to: data.to_year }), message: t('roll.confirm', { move: counts.move, graduate: counts.graduate, to: data.to_year }),
      confirmLabel: t('roll.start', { year: data.to_year }) }))) return
    setBusy(true)
    setError(null)
    try {
      const items = rows.map((row) => {
        const c = choiceFor(row)
        return { learner_id: row.learner_id, include: c.include, graduate: c.include && c.grade === GRADUATE,
          new_grade: c.include && c.grade !== GRADUATE ? c.grade : null }
      })
      const { data: res } = await runRollover(toId, { items, copy_assignments: copyAssignments })
      setResult(res)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (result) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <h1 className="text-3xl font-bold text-ink">{t('roll.doneTitle', { year: result.to_year })}</h1>
        <p className="rounded-xl bg-primary-tint p-4 text-primary" role="status">
          ✓ {t('roll.done', { moved: result.moved, graduated: result.graduated, skipped: result.skipped, copied: result.assignments_copied })}
        </p>
        <p className="text-muted">{t('roll.nextSteps')}</p>
        <Link className={primaryButtonClass} to="/dashboard">{t('nav.home')}</Link>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <header>
        <Link className="text-sm text-primary hover:underline" to="/admin/school-year">← {t('sy.title')}</Link>
        <h1 className="mt-1 text-3xl font-bold text-ink">{t('sy.rolloverTitle')}</h1>
        <p className="text-muted">{t('roll.intro')}</p>
      </header>
      {error && <Alert>{error}</Alert>}
      {targets.length === 0 && <Alert tone="info">{t('sy.addFirst')}</Alert>}
      {targets.length > 0 && (
        <label className="block max-w-xs text-sm font-medium">{t('roll.to')}
          <select className={inputClass} onChange={(e) => setParams({ to: e.target.value })} value={toId ?? ''}>
            {targets.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
          </select>
        </label>
      )}
      {preview.error && preview.key === toId && <Alert>{preview.error}</Alert>}

      {data && (
        <>
          <p className="font-medium text-ink">{t('roll.from', { from: data.from_year, to: data.to_year, count: rows.length })}</p>
          <div className="overflow-x-auto rounded-xl bg-surface shadow">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-ground text-muted">
                <tr>
                  <th className="px-3 py-2 font-medium">{t('roll.include')}</th>
                  <th className="px-3 py-2 font-medium">{t('roll.learner')}</th>
                  <th className="px-3 py-2 font-medium">{t('roll.now')}</th>
                  <th className="px-3 py-2 font-medium">{t('roll.next', { year: data.to_year })}</th>
                  <th className="px-3 py-2 font-medium">{t('roll.teachers')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.length === 0 && <tr><td className="px-3 py-6 text-center text-muted" colSpan={5}>{t('roll.empty')}</td></tr>}
                {rows.map((row) => {
                  const c = choiceFor(row)
                  return (
                    <tr className={c.include ? '' : 'opacity-60'} key={row.learner_id}>
                      <td className="px-3 py-2">
                        <input aria-label={t('roll.includeOne', { name: row.full_name })} checked={c.include} className="h-5 w-5"
                          onChange={(e) => setChoice(row, { include: e.target.checked })} type="checkbox" />
                      </td>
                      <td className="px-3 py-2"><span className="font-medium">{row.full_name}</span> <span className="text-muted">{row.learner_code}</span></td>
                      <td className="px-3 py-2">{GRADE_LABELS[row.grade_level] ?? row.grade_level} · {row.section}</td>
                      <td className="px-3 py-2">
                        <select aria-label={t('roll.nextFor', { name: row.full_name })} className={`${inputClass} mt-0 w-auto`} disabled={!c.include}
                          onChange={(e) => setChoice(row, { grade: e.target.value })} value={c.grade}>
                          {GRADE_LEVELS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
                          <option value={GRADUATE}>{t('roll.graduates')}</option>
                        </select>
                      </td>
                      <td className="px-3 py-2 text-muted">{row.teachers.join(', ') || '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <label className="flex min-h-11 items-center gap-2">
            <input checked={copyAssignments} className="h-5 w-5" onChange={(e) => setCopyAssignments(e.target.checked)} type="checkbox" />
            {t('roll.copyTeachers')}
          </label>
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-ground p-4">
            <p className="flex-1">{t('roll.summary', { move: counts.move, graduate: counts.graduate, skip: counts.skip })}</p>
            <Link className={secondaryButtonClass} to="/admin/school-year">{t('common.cancel')}</Link>
            <button className={primaryButtonClass} disabled={busy || rows.length === 0} onClick={submit} type="button">
              {busy ? t('common.saving') : t('roll.start', { year: data.to_year })}
            </button>
          </div>
        </>
      )}
      {confirmDialog}
    </div>
  )
}
