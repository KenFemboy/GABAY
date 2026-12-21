import { Copy } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { cardClass, primaryButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import useT from '../../shared/i18n/useT'

/**
 * A password the server just made, shown once: after Done it cannot be seen again (only a
 * new one can be made). Focus moves here so a screen reader hears it.
 */
export default function OneTimePassword({ name, password, onDone }) {
  const { t } = useT()
  const heading = useRef(null)
  const [copied, setCopied] = useState(null)
  useEffect(() => { heading.current?.focus() }, [])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password)
      setCopied('ok')
    } catch {
      setCopied('failed')
    }
  }

  return (
    <section aria-labelledby="one-time-title" className={`${cardClass} space-y-4 p-5 lg:order-2`}>
      <h2 className="text-lg font-semibold text-ink focus:outline-none" id="one-time-title" ref={heading} tabIndex={-1}>
        {t('users.oneTime.title', { name })}
      </h2>
      <p className="rounded-control border border-line-strong bg-ground px-4 py-3 text-center font-mono text-2xl tracking-wider text-ink select-all" translate="no">
        {password}
      </p>
      <p className="text-body2">{t('users.oneTime.handOver')}</p>
      <p className="text-sm text-muted">{t('users.oneTime.once')}</p>
      <div className="flex flex-wrap gap-3">
        <button className={secondaryButtonClass} onClick={copy} type="button">
          <Copy aria-hidden="true" className="h-5 w-5" />{t('users.oneTime.copy')}
        </button>
        <button className={primaryButtonClass} onClick={onDone} type="button">{t('users.oneTime.done')}</button>
      </div>
      <p aria-live="polite" className="text-sm text-primary-dark">
        {copied === 'ok' && t('users.oneTime.copied')}
        {copied === 'failed' && <span className="text-danger-text">{t('users.oneTime.copyFailed')}</span>}
      </p>
    </section>
  )
}
