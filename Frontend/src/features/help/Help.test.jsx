import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { ROLES } from '../../auth/roles'
import Sidebar from '../../shared/components/Sidebar'
import en from '../../shared/i18n/en'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import HelpPage from './HelpPage'
import { GENERAL_TOPIC, HELP_TOPICS, STATUS_LABELS, TERM_KEYS, topicFor } from './helpTopics'

describe('help topics', () => {
  it('picks the topic of the page that is open', () => {
    expect(topicFor('/learners/12/ieps/3', ROLES.SNED_COORDINATOR).key).toBe('iep')
    expect(topicFor('/learners/new', ROLES.SNED_COORDINATOR).key).toBe('newLearner')
    expect(topicFor('/learners/12', ROLES.TEACHER).key).toBe('learner')
    expect(topicFor('/learners/12/assessments/4/check', ROLES.SCHOOL_HEAD).key).toBe('check')
    expect(topicFor('/admin/school-year/rollover', ROLES.SYSTEM_ADMIN).key).toBe('schoolYear')
    expect(topicFor('/admin/users', ROLES.TEACHER)).toBe(GENERAL_TOPIC) // not a page for this role
    expect(topicFor('/help', ROLES.TEACHER)).toBe(GENERAL_TOPIC)
  })

  it('has every sentence in the English file', () => {
    const keys = ['help.title', 'help.words', 'help.ask', 'help.ask.accounts', 'help.ask.learners']
    for (const topic of [GENERAL_TOPIC, ...HELP_TOPICS]) {
      keys.push(`help.topic.${topic.key}.title`, `help.topic.${topic.key}.purpose`)
      for (let i = 1; i <= topic.steps; i += 1) keys.push(`help.topic.${topic.key}.step.${i}`)
      for (const name of topic.statuses ?? []) keys.push(STATUS_LABELS[name], `help.status.${name}`)
    }
    for (const key of TERM_KEYS) keys.push(`term.${key}`, `term.${key}.def`)
    expect(keys.filter((key) => !en[key])).toEqual([])
  })
})

describe('Help', () => {
  it('opens short help for this page from the sidebar, with words and who to ask', async () => {
    const user = userEvent.setup()
    renderWithAuth(<Sidebar apiStatus="connected" onSignOut={vi.fn()} user={USERS.coordinator} />, { user: USERS.coordinator, route: '/learners' })
    const button = screen.getByRole('button', { name: 'Help' })
    await user.click(button)
    const panel = screen.getByRole('dialog', { name: 'Help' })
    expect(within(panel).getByRole('heading', { name: 'Learners' })).toBeInTheDocument()
    expect(within(panel).getByText('Press the button under "Next step" to do that step.')).toBeInTheDocument()
    expect(within(panel).getByText('With the teacher:')).toBeInTheDocument()
    expect(within(panel).getByText('The teacher does the next step: logging the week.')).toBeInTheDocument()
    expect(within(panel).getByRole('heading', { name: 'Words used in GABAY' })).toBeInTheDocument()
    expect(within(panel).getByText('Aim line')).toBeInTheDocument()
    expect(within(panel).getByText('Accounts and passwords: the System Administrator.')).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: 'All help topics' })).toHaveAttribute('href', '/help')
    expect(within(panel).queryByRole('link', { name: /http/ })).not.toBeInTheDocument() // no outside links

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(button).toHaveFocus()
  })

  it('lists every topic for the role on the Help page', () => {
    renderWithAuth(<HelpPage />, { user: USERS.teacher, route: '/help' })
    expect(screen.getByRole('heading', { level: 1, name: 'Help' })).toBeInTheDocument()
    const contents = screen.getByRole('navigation', { name: 'Help topics' })
    expect(within(contents).getByRole('link', { name: 'Log the week' })).toHaveAttribute('href', '#help-logWeek')
    expect(screen.getByRole('heading', { level: 2, name: 'Log the week' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Users' })).not.toBeInTheDocument() // Administrator only
    expect(screen.getByRole('heading', { level: 2, name: 'Who to ask' })).toBeInTheDocument()
  })
})
