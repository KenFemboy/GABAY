import { useId, useState } from 'react'
import { Link } from 'react-router-dom'

/*
 * Small SVG/HTML charts for the Analytics page, following the dataviz method:
 * bars <= 24px with 4px rounded data-ends, 2px surface gaps between segments,
 * 2px lines + 8px markers, recessive hairline grid, one axis, legend for >= 2
 * series, selective direct labels, text in text inks (never series colours),
 * hover/focus tooltips, and a table view. Series colours are reference-palette
 * categorical slots 1-2 (validated light + dark); status colours are the reserved
 * status palette and always come with an icon + label.
 */

const SERIES = ['#257de0', '#f47230']
const INK = '#191919'
const INK2 = '#666666'
const GRID = '#e7e7e7'
const AXIS = '#c2c2c2'

function TableToggle({ shown, onToggle }) {
  return (
    <button className="text-xs text-indigo-600 hover:underline" onClick={onToggle} type="button">
      {shown ? 'Show chart' : 'Show table'}
    </button>
  )
}

/** Horizontal bars. rows: [{ key, label, value, color, icon?, to? }]. Value printed at the bar tip. */
export function HBarChart({ rows, unitLabel = '' }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="space-y-2">
      {rows.map((r) => {
        const pct = (r.value / max) * 100
        const body = (
          <div className="group grid grid-cols-[10rem_1fr] items-center gap-3 rounded px-1 py-0.5 hover:bg-slate-50">
            <span className="flex items-center gap-1.5 truncate text-sm text-slate-700">
              {r.icon && <span aria-hidden="true" className="w-4 shrink-0 text-center">{r.icon}</span>}
              {r.label}
            </span>
            <span className="flex items-center gap-2">
              <span className="relative h-5 flex-1">
                <span
                  className="absolute inset-y-0 left-0 rounded-r-[4px] transition-opacity group-hover:opacity-80"
                  style={{ width: r.value ? `max(${pct}%, 3px)` : 0, background: r.color, maxHeight: 24 }}
                />
              </span>
              <span className="w-12 text-right text-sm font-semibold tabular-nums text-slate-900">{r.value}{unitLabel}</span>
            </span>
          </div>
        )
        return (
          <li key={r.key}>
            {r.to ? <Link aria-label={`${r.label}: ${r.value}. Show the list`} to={r.to}>{body}</Link> : body}
          </li>
        )
      })}
    </ul>
  )
}

/** Tall segmented bar (one whole split into parts) with legend. parts: [{ key, label, value, color, to? }] */
export function SegmentedBar({ parts, totalLabel }) {
  const total = parts.reduce((s, p) => s + p.value, 0)
  const [hover, setHover] = useState(null)
  return (
    <div className="space-y-2">
      <div aria-label={`${totalLabel}: ${parts.map((p) => `${p.label} ${p.value}`).join(', ')}`} className="flex h-7 w-full gap-[2px]" role="img">
        {total === 0 ? (
          <div className="h-full w-full rounded bg-slate-100" />
        ) : (
          parts.filter((p) => p.value > 0).map((p) => {
            const share = Math.round((p.value / total) * 100)
            const seg = (
              <div
                className="flex h-full items-center rounded-[4px] px-2 text-xs font-semibold text-white"
                onBlur={() => setHover(null)}
                onFocus={() => setHover(p.key)}
                onMouseEnter={() => setHover(p.key)}
                onMouseLeave={() => setHover(null)}
                style={{ background: p.color, opacity: hover && hover !== p.key ? 0.75 : 1 }}
                title={`${p.label}: ${p.value} (${share}%)`}
              >
                {share >= 12 ? `${share}%` : ''}
              </div>
            )
            return (
              <div key={p.key} style={{ flexGrow: p.value, flexBasis: 0, minWidth: 4 }}>
                {p.to ? <Link className="block h-full" to={p.to}>{seg}</Link> : seg}
              </div>
            )
          })
        )}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
        {parts.map((p) => (
          <li className="flex items-center gap-1.5" key={p.key}>
            <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />
            {p.to ? <Link className="hover:underline" to={p.to}>{p.label}</Link> : p.label}
            <span className="font-semibold tabular-nums text-slate-900">{p.value}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Horizontal stacked bars. rows: [{ key, label, segments: [{ key, value }] }], groups: [{ key, label, color }] */
export function StackedHBar({ rows, groups, linkFor }) {
  const [table, setTable] = useState(false)
  const max = Math.max(1, ...rows.map((r) => r.segments.reduce((s, x) => s + x.value, 0)))
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
          {groups.map((g) => (
            <li className="flex items-center gap-1.5" key={g.key}>
              <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: g.color }} />
              {g.icon && <span aria-hidden="true">{g.icon}</span>}{g.label}
            </li>
          ))}
        </ul>
        <TableToggle onToggle={() => setTable((v) => !v)} shown={table} />
      </div>
      {table ? (
        <table className="min-w-full text-left text-sm tabular-nums">
          <thead className="text-xs text-slate-500"><tr><th className="py-1 pr-3">Domain</th>{groups.map((g) => <th className="py-1 pr-3 text-right" key={g.key}>{g.label}</th>)}<th className="py-1 text-right">Total</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.key}>
                <td className="py-1 pr-3">{r.label}</td>
                {groups.map((g) => <td className="py-1 pr-3 text-right" key={g.key}>{r.segments.find((s) => s.key === g.key)?.value ?? 0}</td>)}
                <td className="py-1 text-right font-semibold">{r.segments.reduce((s, x) => s + x.value, 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => {
            const total = r.segments.reduce((s, x) => s + x.value, 0)
            return (
              <li className="grid grid-cols-[9rem_1fr] items-center gap-3" key={r.key}>
                <Link className="truncate text-sm text-slate-700 hover:underline" to={linkFor(r.key)}>{r.label}</Link>
                <span className="flex items-center gap-2">
                  <span className="flex h-5 gap-[2px]" style={{ width: `${(total / max) * 100}%` }}>
                    {groups.map((g) => {
                      const v = r.segments.find((s) => s.key === g.key)?.value ?? 0
                      if (!v) return null
                      return (
                        <Link
                          aria-label={`${r.label}, ${g.label}: ${v}`}
                          className="block h-full first:rounded-l-none last:rounded-r-[4px] hover:opacity-80"
                          key={g.key}
                          style={{ flexGrow: v, flexBasis: 0, minWidth: 3, background: g.color }}
                          title={`${r.label} · ${g.label}: ${v}`}
                          to={linkFor(r.key, g.key)}
                        />
                      )
                    })}
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-slate-900">{total}</span>
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

const W = 640
const H = 220
const M = { top: 14, right: 84, bottom: 28, left: 36 }

/** Multi-series monthly line chart. labels: ['2025-06', ...], series: [{ key, label, values }] */
export function LineChart({ labels, series }) {
  const id = useId()
  const [hover, setHover] = useState(null)
  const [table, setTable] = useState(false)
  const n = labels.length
  const max = Math.max(1, ...series.flatMap((s) => s.values))
  const nice = (v) => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= v) }
  const yMax = nice(max)
  const x = (i) => M.left + (n === 1 ? (W - M.left - M.right) / 2 : (i / (n - 1)) * (W - M.left - M.right))
  const y = (v) => M.top + (1 - v / yMax) * (H - M.top - M.bottom)
  const monthLabel = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', timeZone: 'UTC' })
  const step = Math.max(1, Math.ceil(n / 8))

  const onMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - rect.left) / rect.width) * W
    let best = 0
    for (let i = 0; i < n; i += 1) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i
    setHover(best)
  }

  return (
    <figure className="space-y-2">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <span className="flex flex-wrap gap-4">
          {series.map((s, i) => (
            <span className="inline-flex items-center gap-1.5" key={s.key}>
              <svg aria-hidden="true" height="10" width="22"><line stroke={SERIES[i]} strokeLinecap="round" strokeWidth="2" x1="1" x2="21" y1="5" y2="5" /><circle cx="11" cy="5" fill={SERIES[i]} r="4" /></svg>
              {s.label}
            </span>
          ))}
        </span>
        <TableToggle onToggle={() => setTable((v) => !v)} shown={table} />
      </figcaption>
      {table ? (
        <div className="max-h-72 overflow-auto rounded border border-slate-200">
          <table className="min-w-full text-left text-sm tabular-nums">
            <thead className="sticky top-0 bg-slate-50 text-xs text-slate-600"><tr><th className="px-3 py-1.5">Month</th>{series.map((s) => <th className="px-3 py-1.5 text-right" key={s.key}>{s.label}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {labels.map((m, i) => <tr key={m}><td className="px-3 py-1">{m}</td>{series.map((s) => <td className="px-3 py-1 text-right" key={s.key}>{s.values[i]}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <svg aria-describedby={`${id}-sum`} className="h-auto w-full touch-none select-none" onPointerLeave={() => setHover(null)} onPointerMove={onMove} role="img" viewBox={`0 0 ${W} ${H}`}>
            {[0, 0.5, 1].map((f) => (
              <g key={f}>
                <line stroke={f === 0 ? AXIS : GRID} strokeWidth="1" x1={M.left} x2={W - M.right} y1={y(yMax * f)} y2={y(yMax * f)} />
                <text className="tabular-nums" dominantBaseline="middle" fill={INK2} fontSize="11" textAnchor="end" x={M.left - 6} y={y(yMax * f)}>{Math.round(yMax * f)}</text>
              </g>
            ))}
            {labels.map((m, i) => (i % step === 0 || i === n - 1) && (
              <text fill={INK2} fontSize="11" key={m} textAnchor="middle" x={x(i)} y={H - 8}>{monthLabel(m)}</text>
            ))}
            {hover != null && <line stroke={AXIS} strokeWidth="1" x1={x(hover)} x2={x(hover)} y1={M.top} y2={H - M.bottom} />}
            {series.map((s, si) => (
              <g key={s.key}>
                <path d={s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')} fill="none" stroke={SERIES[si]} strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
                {s.values.map((v, i) => (hover === i || i === n - 1) && (
                  <circle cx={x(i)} cy={y(v)} fill={SERIES[si]} key={i} r="4" stroke="#fff" strokeWidth="2" />
                ))}
                <text dominantBaseline="middle" fill={INK} fontSize="11" x={x(n - 1) + 8} y={y(s.values[n - 1]) + (si === 0 ? -7 : 7)}>
                  {s.label.split(' ')[0]} {s.values[n - 1]}
                </text>
              </g>
            ))}
          </svg>
          {hover != null && (
            <div className="pointer-events-none absolute z-10 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
              style={{ left: `${(x(hover) / W) * 100}%`, top: 8, transform: x(hover) > W * 0.6 ? 'translateX(calc(-100% - 10px))' : 'translateX(10px)' }}>
              <div className="mb-1 text-slate-600">{new Date(`${labels[hover]}-01T00:00:00Z`).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })}</div>
              {series.map((s, si) => (
                <div className="flex items-center gap-2" key={s.key}>
                  <svg aria-hidden="true" height="4" width="14"><line stroke={SERIES[si]} strokeWidth="2" x1="0" x2="14" y1="2" y2="2" /></svg>
                  <span className="font-semibold tabular-nums text-slate-900">{s.values[hover]}</span>
                  <span className="text-slate-600">{s.label}</span>
                </div>
              ))}
            </div>
          )}
          <p className="sr-only" id={`${id}-sum`}>{series.map((s) => `${s.label}: ${s.values.reduce((a, b) => a + b, 0)} in total`).join('. ')}</p>
        </div>
      )}
    </figure>
  )
}
