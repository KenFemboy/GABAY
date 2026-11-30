import { Link } from 'react-router-dom'

import { secondaryButtonClass } from '../forms/styles'

/** One sentence and, when there is one, the next action. */
export default function EmptyState({ message, actionLabel, to }) {
  return (
    <div className="rounded-xl border border-dashed border-control-border bg-surface px-6 py-8 text-center">
      <p className="text-muted">{message}</p>
      {actionLabel && to && <Link className={`${secondaryButtonClass} mt-4 text-sm`} to={to}>{actionLabel}</Link>}
    </div>
  )
}
