import { Link, useLocation } from 'react-router-dom'

import useAuth from '../../auth/useAuth'
import SidePanel from '../../shared/components/SidePanel'
import useT from '../../shared/i18n/useT'
import { HelpTopic, HelpWordsAndPeople } from './HelpContent'
import { topicFor } from './helpTopics'

/** Short help for the page that is open, the glossary and who to ask. */
export default function HelpPanel({ onClose }) {
  const { t } = useT()
  const { user } = useAuth()
  const { pathname } = useLocation()
  const topic = topicFor(pathname, user.role)
  return (
    <SidePanel closeLabel={t('help.close')} onClose={onClose} title={t('help.title')}>
      <div className="space-y-6">
        <HelpTopic topic={topic} />
        <HelpWordsAndPeople />
        <Link className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline" onClick={onClose} to="/help">
          {t('help.all')}
        </Link>
      </div>
    </SidePanel>
  )
}
