import useAuth from '../../auth/useAuth'
import Card from '../../shared/components/Card'
import PageHeader from '../../shared/components/PageHeader'
import useT from '../../shared/i18n/useT'
import { HelpTopic, HelpWordsAndPeople } from './HelpContent'
import { GENERAL_TOPIC, topicsFor } from './helpTopics'

/** Every help topic for the reader's role, for people who want to read it all. */
export default function HelpPage() {
  const { t } = useT()
  const { user } = useAuth()
  const topics = [GENERAL_TOPIC, ...topicsFor(user.role)]
  return (
    <div className="space-y-6">
      <PageHeader subtitle={t('help.pageIntro')} title={t('help.title')} />
      <nav aria-label={t('help.contents')}>
        <ul className="flex flex-wrap gap-2">
          {topics.map((topic) => (
            <li key={topic.key}>
              <a className="inline-flex min-h-11 items-center rounded-lg px-3 text-primary hover:bg-surface hover:underline" href={`#help-${topic.key}`}>
                {t(`help.topic.${topic.key}.title`)}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="grid gap-4 lg:grid-cols-2">
        {topics.map((topic) => (
          <Card className="scroll-mt-4" id={`help-${topic.key}`} key={topic.key}><HelpTopic as="h2" topic={topic} /></Card>
        ))}
      </div>
      <Card className="space-y-6"><HelpWordsAndPeople as="h2" /></Card>
    </div>
  )
}
