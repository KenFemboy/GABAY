import { Link } from 'react-router-dom'

import useT from '../../i18n/useT'
import { primaryButtonClass, secondaryButtonClass } from '../forms/styles'

const TONE = {
  alert: { icon: '▼', className: 'bg-error-bg text-error-fg' },
  check: { icon: '!', className: 'bg-status-check-bg text-status-check-fg' },
  reading: { icon: '◔', className: 'bg-status-reading-bg text-status-reading-fg' },
  info: { icon: 'i', className: 'bg-canvas text-muted' },
  done: { icon: '✓', className: 'bg-status-done-bg text-status-done-fg' },
}

/** One to-do item on a role home: what, for whom, one action. Strings come from home.card.<key>. */
export default function TodoCard({ card, title, children }) {
  const { t } = useT()
  const tone = TONE[card.tone] ?? TONE.info
  const heading = title ?? t(`home.card.${card.key}`, { count: card.count })
  const action = t(`home.card.${card.key}.action`)
  const urgent = card.tone === 'alert' || card.tone === 'check'
  return (
    <section aria-label={heading} className="flex flex-col gap-3 rounded-xl bg-surface p-4 shadow sm:p-5">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-semibold ${tone.className}`}>
          {tone.icon}
        </span>
        <h2 className="text-lg font-semibold text-ink">{heading}</h2>
      </div>
      {children}
      {!children && card.items?.length > 0 && (
        <ul className="space-y-1 text-sm">
          {card.items.map((item, i) => (
            <li key={`${item.label}-${i}`}>
              {item.to ? (
                <Link className="flex min-h-11 items-center justify-between gap-2 rounded-lg px-2 hover:bg-canvas" to={item.to}>
                  <span className="font-medium text-primary">{item.label}</span>
                  {item.sublabel && <span className="text-muted">{item.sublabel}</span>}
                </Link>
              ) : (
                <div className="flex min-h-11 items-center justify-between gap-2 px-2">
                  <span className="text-ink">{item.label}</span>
                  {item.sublabel && <span className="text-muted">{item.sublabel}</span>}
                </div>
              )}
            </li>
          ))}
          {card.count > card.items.length && <li className="px-2 text-muted">+{card.count - card.items.length}</li>}
        </ul>
      )}
      {card.to && card.tone !== 'reading' && (
        <Link className={`${urgent ? primaryButtonClass : secondaryButtonClass} self-start text-sm`} to={card.to}>{action}</Link>
      )}
      {card.tone === 'reading' && <p className="text-sm text-muted">{action}</p>}
    </section>
  )
}
