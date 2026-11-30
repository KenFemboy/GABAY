import { useId, useState } from 'react'

import useT from '../../i18n/useT'

/**
 * A glossary term with an explanation that opens on hover, keyboard focus or tap.
 * termKey: 'iep' | 'ilaw' | 'baseline' | 'target' | 'aimLine' | 'presentLevel'
 */
export default function Term({ termKey, children }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const id = useId()
  const label = t(`term.${termKey}`)
  return (
    <span className="relative inline-flex items-center gap-1" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      {children ?? label}
      <button
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        aria-label={t('term.open', { term: label })}
        className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-control-border text-xs text-muted hover:bg-canvas"
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((o) => !o)}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false) }}
        type="button"
      >
        i
      </button>
      {open && (
        <span className="absolute left-0 top-full z-20 mt-1 w-64 rounded-lg bg-ink p-3 text-sm font-normal text-white shadow-lg" id={id} role="tooltip">
          {t(`term.${termKey}.def`)}
        </span>
      )}
    </span>
  )
}
