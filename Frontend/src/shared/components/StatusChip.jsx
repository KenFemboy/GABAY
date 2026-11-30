import useT from '../../i18n/useT'
import { STATUS_META } from '../status'

/** Icon + word + colour; never colour alone. status: reading | check | done | not_started. */
export default function StatusChip({ status, label }) {
  const { t } = useT()
  const meta = STATUS_META[status] ?? STATUS_META.not_started
  return (
    <span className={`inline-flex min-h-6 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-medium ${meta.className}`}>
      <span aria-hidden="true" className={status === 'reading' ? 'motion-safe:animate-pulse' : undefined}>{meta.icon}</span>
      {label ?? t(meta.labelKey)}
    </span>
  )
}
