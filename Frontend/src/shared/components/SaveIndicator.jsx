import useT from '../../i18n/useT'
import { getErrorMessage } from '../utils/apiError'

/** "Saving…" / "Saved 10:42" / "Not saved — Retry". Announced politely to screen readers. */
export default function SaveIndicator({ status, savedAt, error, pending, onRetry }) {
  const { t } = useT()
  let content = null
  if (status === 'saving') content = <span className="text-muted">{t('autosave.saving')}</span>
  else if (status === 'error') {
    content = (
      <span className="text-error-fg">
        {t('autosave.failed')} {getErrorMessage(error, '')}{' '}
        <button className="font-semibold underline" onClick={onRetry} type="button">{t('autosave.retry')}</button>
      </span>
    )
  } else if (pending) content = <span className="text-muted">{t('autosave.pending')}</span>
  else if (status === 'saved' && savedAt) {
    content = <span className="text-status-done-fg">✓ {t('autosave.saved', { time: savedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) })}</span>
  }
  return <p aria-live="polite" className="min-h-6 text-sm">{content}</p>
}
