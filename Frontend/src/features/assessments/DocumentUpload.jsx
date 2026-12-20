import { useState } from 'react'

import { primaryButtonClass } from '../../shared/forms/styles'
import useT from '../../shared/i18n/useT'
import { getErrorMessage } from '../../shared/utils/apiError'
import { sendPages } from './pages'
import PagesField from './PagesField'

/** Pages for a report that was saved without them (or whose file was removed). */
export default function DocumentUpload({ assessmentId, onUploaded }) {
  const { t } = useT()
  const [pages, setPages] = useState([])
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState(null)

  const upload = async () => {
    setProgress(0)
    setError(null)
    try {
      const { data } = await sendPages(assessmentId, pages, setProgress)
      onUploaded(data)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setProgress(null)
    }
  }

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-body2">{t('pages.title')}</h3>
      <PagesField error={error} onChange={setPages} onError={setError} pages={pages} progress={progress} />
      <button className={primaryButtonClass} disabled={pages.length === 0 || progress !== null} onClick={upload} type="button">
        {progress !== null ? t('pages.uploading') : t('pages.upload')}
      </button>
    </div>
  )
}
