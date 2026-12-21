import { useId } from 'react'

import useT from '../../shared/i18n/useT'
import { STATUS_LABELS, TERM_KEYS } from './helpTopics'

/** One help topic: what the page is for, its steps and what its statuses mean. */
export function HelpTopic({ topic, as: Heading = 'h3' }) {
  const { t } = useT()
  const id = useId()
  const base = `help.topic.${topic.key}`
  return (
    <section aria-labelledby={id} className="space-y-2">
      <Heading className="text-lg font-semibold text-ink" id={id}>{t(`${base}.title`)}</Heading>
      <p className="text-body2">{t(`${base}.purpose`)}</p>
      <ol className="list-decimal space-y-1 pl-6 text-body2">
        {Array.from({ length: topic.steps }, (_, i) => <li key={i}>{t(`${base}.step.${i + 1}`)}</li>)}
      </ol>
      {topic.statuses && (
        <>
          <p className="pt-1 text-sm font-semibold text-ink">{t('help.statuses')}</p>
          <dl className="space-y-1 text-sm">
            {topic.statuses.map((name) => (
              <div key={name}>
                <dt className="inline font-semibold text-ink">{t(STATUS_LABELS[name])}: </dt>
                <dd className="inline text-body2">{t(`help.status.${name}`)}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  )
}

/** "Words used in GABAY" (from the Term definitions) and "Who to ask". */
export function HelpWordsAndPeople({ as: Heading = 'h3' }) {
  const { t } = useT()
  const id = useId()
  return (
    <>
      <section aria-labelledby={`${id}-words`} className="space-y-2">
        <Heading className="text-lg font-semibold text-ink" id={`${id}-words`}>{t('help.words')}</Heading>
        <dl className="space-y-2">
          {TERM_KEYS.map((key) => (
            <div key={key}>
              <dt className="font-semibold text-ink">{t(`term.${key}`)}</dt>
              <dd className="text-body2">{t(`term.${key}.def`)}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section aria-labelledby={`${id}-ask`} className="space-y-2">
        <Heading className="text-lg font-semibold text-ink" id={`${id}-ask`}>{t('help.ask')}</Heading>
        <ul className="list-disc space-y-1 pl-6 text-body2">
          <li>{t('help.ask.accounts')}</li>
          <li>{t('help.ask.learners')}</li>
        </ul>
      </section>
    </>
  )
}
