import { useEffect, useState } from 'react'

import { getDocumentUrl } from '../../../api/assessmentApi'
import useT from '../../../shared/i18n/useT'
import Alert from '../../../shared/components/Alert'
import { getErrorMessage } from '../../../shared/utils/apiError'

/** The report itself. Signed links are short-lived, so they are refreshed before they expire. */
export default function DocumentPane({ assessmentId, document, pageNumber }) {
  const { t } = useT()
  const [state, setState] = useState({ url: null, error: null })

  useEffect(() => {
    let active = true
    let timer
    const load = () => {
      getDocumentUrl(assessmentId)
        .then(({ data }) => {
          if (!active) return
          setState({ url: data.url, error: null })
          timer = setTimeout(load, Math.max(5, data.expires_in - 5) * 1000)
        })
        .catch((err) => { if (active) setState({ url: null, error: getErrorMessage(err) }) })
    }
    load()
    return () => { active = false; clearTimeout(timer) }
  }, [assessmentId])

  const isPdf = document.mime_type === 'application/pdf'
  return (
    <div className="flex h-[60vh] items-center justify-center overflow-auto rounded-lg border border-line bg-canvas lg:h-[70vh]">
      {state.error && <div className="p-4"><Alert>{state.error}</Alert></div>}
      {!state.error && !state.url && <p className="text-muted">{t('review.loadingReport')}</p>}
      {state.url && isPdf && (
        // The key makes the browser's viewer jump to the selected page.
        <iframe className="h-full w-full" key={`${state.url}#${pageNumber}`} src={`${state.url}#page=${pageNumber}`} title={document.original_filename} />
      )}
      {state.url && !isPdf && (
        <img alt={document.original_filename} className="max-h-full max-w-full object-contain" src={state.url} />
      )}
    </div>
  )
}
