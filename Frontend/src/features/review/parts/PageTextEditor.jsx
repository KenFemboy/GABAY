import { useState } from 'react'

import { updateOcrPage } from '../../../api/assessmentApi'
import useT from '../../../shared/i18n/useT'
import Alert from '../../../shared/components/Alert'
import { primaryButtonClass, secondaryButtonClass } from '../../../shared/forms/styles'
import { getErrorMessage } from '../../../shared/utils/apiError'

/** "Fix the text of this page": the words GABAY read on one page, editable before approval. */
export default function PageTextEditor({ assessmentId, page, editable, onSaved }) {
  const { t } = useT()
  const saved = page.reviewed_text ?? page.raw_text
  const [text, setText] = useState(saved)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const dirty = text !== saved

  const save = async (value) => {
    setBusy(true)
    setError(null)
    try {
      const { data } = await updateOcrPage(assessmentId, page.page_number, value)
      setText(data.reviewed_text ?? data.raw_text)
      onSaved(data)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (page.status === 'failed') return <Alert>{t('review.pageUnreadable')}</Alert>
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-ink" htmlFor={`page-text-${page.page_number}`}>
        {t('review.pageText', { page: page.page_number })}
      </label>
      <textarea
        className="h-64 w-full resize-y rounded-lg border border-control-border p-3 font-mono text-sm text-ink read-only:bg-canvas"
        id={`page-text-${page.page_number}`}
        onChange={(e) => setText(e.target.value)}
        readOnly={!editable}
        spellCheck
        value={text}
      />
      {error && <Alert>{error}</Alert>}
      {editable && (
        <div className="flex flex-wrap gap-2">
          <button className={`${primaryButtonClass} text-sm`} disabled={!dirty || busy} onClick={() => save(text)} type="button">
            {busy ? t('common.saving') : t('review.savePage')}
          </button>
          {page.reviewed_text !== null && (
            <button className={`${secondaryButtonClass} text-sm`} disabled={busy} onClick={() => save(null)} type="button">{t('review.undoFix')}</button>
          )}
        </div>
      )}
    </div>
  )
}
