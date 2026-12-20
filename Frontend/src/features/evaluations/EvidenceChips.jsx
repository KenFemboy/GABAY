import { useState } from 'react'

import { quietButtonClass } from '../../shared/forms/styles'
import useT from '../../shared/i18n/useT'
import { describeChip } from './evidence'

const SHOWN = 8

/** The records behind a paragraph: date and value of each, and on request everything they say. */
export default function EvidenceChips({ ids, snapshot, records, part }) {
  const { t, lang } = useT()
  const [open, setOpen] = useState(false)
  if (!ids?.length) return null
  const chips = ids.map((id) => ({ id, ...describeChip(snapshot, records, id, t, lang === 'fil' ? 'fil-PH' : 'en-PH') }))
  return (
    <div>
      {open ? (
        <ul aria-label={t('eval.recordsOf', { part })} className="space-y-1 rounded-control bg-ground px-3 py-2 text-sm text-body2">
          {chips.map((chip) => <li className="wrap-anywhere" key={chip.id}>{chip.full}</li>)}
        </ul>
      ) : (
        <ul aria-label={t('eval.recordsOf', { part })} className="flex flex-wrap gap-2 text-sm">
          {chips.slice(0, SHOWN).map((chip) => <li className="rounded-full bg-line-soft px-3 py-1 text-body2" key={chip.id}>{chip.label}</li>)}
          {chips.length > SHOWN && <li className="px-1 py-1 text-muted">{t('eval.moreRecords', { count: chips.length - SHOWN })}</li>}
        </ul>
      )}
      <button aria-expanded={open} className={`${quietButtonClass} px-0! text-sm`} onClick={() => setOpen((o) => !o)} type="button">
        {t(open ? 'eval.hideRecords' : 'eval.showRecords')}
      </button>
    </div>
  )
}
