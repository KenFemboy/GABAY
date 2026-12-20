import useT from '../../shared/i18n/useT'
import { EVIDENCE_LABELS } from './constants'

const SHOWN = 5

/** The last few records of one goal, newest first: result, what it came from, when. */
export default function RecentRecords({ gp, entries, format }) {
  const { t, lang } = useT()
  const records = [...gp.points, ...gp.other]
    .sort((a, b) => b.recorded_on.localeCompare(a.recorded_on) || b.id - a.id)
    .slice(0, SHOWN)
  const now = new Date()
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  const day = (iso) => (iso === today ? t('progress.today')
    : new Date(`${iso}T00:00:00`).toLocaleDateString(lang === 'fil' ? 'fil-PH' : 'en-PH', { month: 'short', day: 'numeric' }))
  const result = (r) => {
    if (r.evidence_type === 'grade') return `${r.grading_period} ${EVIDENCE_LABELS.grade.toLowerCase()}`
    if (r.value == null) return null
    return r.out_of ? t('progress.of', { value: r.value, total: r.out_of }) : format(r.value, r.unit)
  }
  const source = (r) => (r.evidence_type === 'grade' ? `${r.subject} ${r.value}`
    : entries.find((e) => e.id === r.ilaw_entry_id)?.title ?? EVIDENCE_LABELS[r.evidence_type] ?? r.evidence_type)

  return (
    <section>
      <h3 className="text-sm font-semibold text-ink">{t('progress.recent')}</h3>
      {records.length === 0 ? <p className="mt-1 text-sm text-muted">{t('progress.noRecords')}</p> : (
        <ul className="divide-y divide-line-soft">
          {records.map((r) => (
            <li className="flex items-baseline justify-between gap-3 py-2 text-sm" key={r.id}>
              <span className="min-w-0 text-body2">
                {result(r) && <><strong className="text-ink">{result(r)}</strong> · </>}{source(r)}
                {r.note && <span className="block text-muted">{r.note}</span>}
              </span>
              <time className="shrink-0 text-muted" dateTime={r.recorded_on}>{day(r.recorded_on)}</time>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
