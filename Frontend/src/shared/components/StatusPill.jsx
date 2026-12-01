import useT from '../i18n/useT'
import { STATUS_META } from '../status'

/**
 * Icon + word + colour (never colour alone).
 * variant: reading | check | done | failed | behind | strong | possible | not_started.
 */
export default function StatusPill({ variant, status, label, className = '' }) {
  const { t } = useT()
  const kind = variant ?? status
  const meta = STATUS_META[kind] ?? STATUS_META.not_started
  const { Icon } = meta
  return (
    <span className={`inline-flex min-h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-0.5 text-sm font-semibold ${meta.className} ${className}`.trim()}>
      <Icon aria-hidden="true" className={`h-4 w-4 shrink-0 ${kind === 'reading' ? 'motion-safe:animate-spin' : ''}`} />
      {label ?? t(meta.labelKey)}
    </span>
  )
}
