/** One number about a goal: started, now or ended, target. `main` is the one to look at first. */
export default function ProgressTile({ label, value, main }) {
  return (
    <div className={`min-w-0 flex-1 rounded-control px-2 py-2.5 whitespace-nowrap sm:min-w-24 ${main ? 'bg-primary-tint text-primary-dark' : 'bg-ground text-ink'}`}>
      <dt className={`text-sm ${main ? '' : 'text-muted'}`}>{label}</dt>
      <dd className="text-xl font-semibold tabular-nums">{value}</dd>
    </div>
  )
}
