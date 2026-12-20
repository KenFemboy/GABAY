import { Link } from 'react-router-dom'

import useT from '../i18n/useT'
import { primaryButtonClass, secondaryButtonClass } from '../forms/styles'

const TONE = {
  alert: { icon: '▼', className: 'bg-danger-tint text-danger-text' },
  check: { icon: '!', className: 'bg-amber-tint text-amber-text' },
  reading: { icon: '◔', className: 'bg-info-tint text-info' },
  info: { icon: 'i', className: 'bg-ground text-muted' },
  done: { icon: '✓', className: 'bg-primary-tint text-primary' },
}

/** One to-do item on a role home: what, `why` (optional), for whom, one action. Strings come from home.card.<key>. */
export default function TodoCard({ card, title, why, children }) {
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
        <div>
          <h2 className="text-lg font-semibold text-ink">{heading}</h2>
          {why && <p className="mt-0.5 text-sm text-body2">{why}</p>}
        </div>
      </div>
      {children}
      {!children && card.items?.length > 0 && (
        <ul className="space-y-1 text-sm">
          {card.items.map((item, i) => (
            <li key={`${item.label}-${i}`}>
              {item.to ? (
                <Link className="flex min-h-11 items-center justify-between gap-2 rounded-lg px-2 hover:bg-ground" to={item.to}>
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
        <Link className={`${urgent ? primaryButtonClass : secondaryButtonClass} text-sm sm:self-start`} to={card.to}>{action}</Link>
      )}
      {card.tone === 'reading' && <p className="text-sm text-muted">{action}</p>}
    </section>
  )
}
