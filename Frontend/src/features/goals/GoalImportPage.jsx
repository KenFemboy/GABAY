import { FileDown } from 'lucide-react'
import { useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { downloadGoalTemplate, importGoals, previewGoalImport } from '../../api/goalsApi'
import FocusLayout from '../../layouts/FocusLayout'
import Alert from '../../shared/components/Alert'
import StatusPill from '../../shared/components/StatusPill'
import FormField from '../../shared/forms/FormField'
import { cardClass, inputClass, primaryButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import useConfirm from '../../shared/hooks/useConfirm'
import useT from '../../shared/i18n/useT'
import { getErrorMessage } from '../../shared/utils/apiError'
import { formatTarget, GRADE_BAND_LABELS, METHOD_LABELS } from './constants'

const COLUMNS = ['area', 'skill', 'condition', 'behavior', 'criterion', 'time_frame', 'measured_by', 'target', 'unit', 'grades']

/** What else a row says, in one line: area · skill · target (measured by) · grades. */
function rowFacts(row) {
  const target = row.target_value != null && row.target_unit ? formatTarget(row) : null
  const method = METHOD_LABELS[row.measurement_method]
  return [row.area, row.skill, target && (method ? `${target} (${method})` : target), GRADE_BAND_LABELS[row.grade_band]]
    .filter(Boolean).join(' · ')
}

/**
 * Import goals from a CSV file (Coordinator only). The server checks every row first; only the
 * good rows are imported, after a confirm step, and they always wait for review.
 */
export default function GoalImportPage() {
  const { t } = useT()
  const navigate = useNavigate()
  const [confirm, confirmDialog] = useConfirm()
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(null) // null | 'checking' | 'importing'
  const [error, setError] = useState(null)
  const [onlyProblems, setOnlyProblems] = useState(false)
  const fileId = useId()

  const choose = async (event) => {
    const chosen = event.target.files?.[0] ?? null
    event.target.value = '' // choosing the same file again (after fixing it) checks it again
    if (!chosen) return
    setFile(chosen)
    setPreview(null)
    setError(null)
    setOnlyProblems(false)
    setBusy('checking')
    try {
      const { data } = await previewGoalImport(chosen)
      setPreview(data)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const template = async () => {
    setError(null)
    try {
      await downloadGoalTemplate()
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  const submit = async () => {
    const yes = await confirm({
      title: t('goals.import.confirmTitle', { count: preview.ready }),
      message: t('goals.import.confirmText'),
      confirmLabel: t('goals.import.confirm'),
    })
    if (!yes) return
    setBusy('importing')
    setError(null)
    try {
      const { data } = await importGoals(file)
      navigate('/goals', { state: { imported: data.imported } })
    } catch (err) {
      setError(getErrorMessage(err))
      setBusy(null)
    }
  }

  const rows = preview ? preview.rows.filter((row) => !onlyProblems || row.errors.length > 0) : []

  return (
    <FocusLayout
      actions={preview && (
        <button className={primaryButtonClass} disabled={busy !== null || preview.ready === 0} onClick={submit} type="button">
          {busy === 'importing' ? t('goals.import.importing') : t('goals.import.submit', { count: preview.ready })}
        </button>
      )}
      backTo="/goals"
      subtitle={t('goals.import.subtitle')}
      title={t('goals.import.title')}
    >
      <div className="mx-auto max-w-4xl space-y-5">
        <p className="text-body2">{t('goals.import.intro')}</p>

        <section aria-labelledby="import-template" className={`${cardClass} space-y-3 p-4 sm:p-5`}>
          <h2 className="text-lg font-semibold text-ink" id="import-template">{t('goals.import.step1')}</h2>
          <p className="text-body2">{t('goals.import.templateText')}</p>
          <button className={secondaryButtonClass} onClick={template} type="button">
            <FileDown aria-hidden="true" className="h-4 w-4" />{t('goals.import.template')}
          </button>
          <details className="rounded-control border border-line px-3 py-2">
            <summary className="flex min-h-11 cursor-pointer items-center font-medium text-ink">{t('goals.import.columns')}</summary>
            <dl className="mt-2 grid gap-x-4 gap-y-2 pb-2 sm:grid-cols-[10rem_1fr]">
              {COLUMNS.map((column) => (
                <div className="contents" key={column}>
                  <dt className="font-mono text-sm font-semibold text-ink">{column}</dt>
                  <dd className="text-sm text-body2">{t(`goals.import.col.${column}`)}</dd>
                </div>
              ))}
            </dl>
          </details>
        </section>

        <section aria-labelledby="import-file" className={`${cardClass} space-y-3 p-4 sm:p-5`}>
          <h2 className="text-lg font-semibold text-ink" id="import-file">{t('goals.import.step2')}</h2>
          <FormField hint={t('goals.import.fileHint')} htmlFor={fileId} label={t('goals.import.file')}>
            <input accept=".csv,text/csv" className={`${inputClass} file:mr-3 file:rounded-control file:border-0 file:bg-primary-wash file:px-3 file:py-1 file:font-semibold file:text-primary-dark`} disabled={busy !== null} id={fileId} onChange={choose} type="file" />
          </FormField>
          <div aria-live="polite" className="space-y-1">
            {busy === 'checking' && <p className="text-muted">{t('goals.import.checking')}</p>}
            {preview && (
              <>
                <p className="font-medium text-ink">{t('goals.import.summary', { count: preview.ready, name: file?.name ?? '' })}</p>
                {preview.with_problems > 0 && <p className="text-body2">{t('goals.import.problems', { count: preview.with_problems })}</p>}
              </>
            )}
          </div>
          {error && <Alert>{error}</Alert>}
        </section>

        {preview && (
          <section aria-labelledby="import-rows" className={`${cardClass} p-4 sm:p-5`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-ink" id="import-rows">{t('goals.import.rows')}</h2>
              {preview.with_problems > 0 && (
                <label className="inline-flex min-h-11 items-center gap-2 text-body2">
                  <input checked={onlyProblems} className="h-5 w-5 accent-primary" onChange={(e) => setOnlyProblems(e.target.checked)} type="checkbox" />
                  {t('goals.import.onlyProblems')}
                </label>
              )}
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[32rem] text-left">
                <caption className="sr-only">{t('goals.import.rows')}</caption>
                <thead className="border-b border-line text-sm text-muted">
                  <tr>
                    <th className="py-2 pr-3 font-semibold" scope="col">{t('goals.import.row')}</th>
                    <th className="py-2 pr-3 font-semibold" scope="col">{t('goals.import.goal')}</th>
                    <th className="py-2 font-semibold" scope="col">{t('goals.import.check')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr className="border-b border-line align-top last:border-0" key={row.row}>
                      <th className="py-3 pr-3 text-sm font-semibold text-muted" scope="row">{row.row}</th>
                      <td className="py-3 pr-3">
                        <p className={row.statement ? 'text-ink' : 'text-muted italic'}>{row.statement ?? t('goals.import.noSentence')}</p>
                        <p className="mt-1 text-sm text-muted">{rowFacts(row)}</p>
                      </td>
                      <td className="w-56 py-3">
                        <StatusPill label={t(row.errors.length ? 'goals.import.leftOut' : 'goals.import.ready')} variant={row.errors.length ? 'failed' : 'done'} />
                        {row.errors.length > 0 && (
                          <ul className="mt-2 space-y-1 text-sm text-danger-text">
                            {row.errors.map((message) => <li key={message}>{message}</li>)}
                          </ul>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
      {confirmDialog}
    </FocusLayout>
  )
}
