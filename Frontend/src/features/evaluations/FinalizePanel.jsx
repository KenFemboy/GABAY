import { Check, TriangleAlert } from 'lucide-react'

import { cardClass, quietButtonClass } from '../../shared/forms/styles'
import useT from '../../shared/i18n/useT'

/** "Ready to finalize?": what is written, and what still needs words (a button goes there). */
export default function FinalizePanel({ check, numbers, canFinalize, busy, onDiscard }) {
  const { t, lang } = useT()
  const list = (indexes) => new Intl.ListFormat(lang === 'fil' ? 'fil' : 'en', { type: 'conjunction' }).format(indexes.map((i) => String(numbers[i])))
  const goTo = (id) => () => {
    const box = document.getElementById(id)
    box?.scrollIntoView?.({ block: 'center' })
    box?.focus({ preventScroll: true })
  }
  const done = (text) => (
    <li className="flex min-h-11 items-center gap-2 text-body2"><Check aria-hidden="true" className="h-5 w-5 shrink-0 text-primary" />{text}</li>
  )
  const open = (key, text, target) => (
    <li className="flex items-center gap-2" key={key}>
      <TriangleAlert aria-hidden="true" className="h-5 w-5 shrink-0 text-amber" />
      <button className={`${quietButtonClass} px-0! text-left`} onClick={goTo(target)} type="button">{text}</button>
    </li>
  )
  return (
    <section aria-labelledby="finalize-title" className={`${cardClass} p-5`}>
      <h2 className="text-lg font-semibold text-ink" id="finalize-title">{t('eval.ready')}</h2>
      <p aria-live="polite" className="text-muted">{check.left > 0 ? t('eval.left', { count: check.left }) : t('eval.allDone')}</p>
      <ul className="mt-2">
        {check.summary ? done(t('eval.summaryDone')) : open('summary', t('eval.summaryOpen'), 'eval-summary')}
        {check.done.length > 0 && done(t('eval.goalsDone', { count: check.done.length, list: list(check.done) }))}
        {check.open.map((i) => open(i, t('eval.goalOpen', { number: numbers[i] }), `narrative-${i}`))}
      </ul>
      {!canFinalize && <p className="mt-2 text-sm text-muted">{t('eval.coordinatorFinalizes')}</p>}
      <button className="mt-2 inline-flex min-h-11 items-center font-semibold text-danger-text hover:underline disabled:opacity-60" disabled={busy} onClick={onDiscard} type="button">{t('eval.discard')}</button>
    </section>
  )
}
