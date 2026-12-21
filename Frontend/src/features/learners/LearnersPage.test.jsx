import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { listLearners } from '../../api/learnersApi'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import LearnersPage from './LearnersPage'

vi.mock('../../api/learnersApi', () => ({ listLearners: vi.fn() }))

const KEYS = ['report', 'findings', 'goals', 'iep', 'tracking']
const journey = (current, state, next_action = null) => ({
  current, state, next_action,
  steps: KEYS.map((key, i) => ({ key, state: !current || i < KEYS.indexOf(current) ? 'done' : key === current ? state : 'not_started' })),
})
const learner = (id, first_name, last_name, extra) => ({
  id, first_name, last_name, middle_name: null, full_name: `${first_name} ${last_name}`, learner_code: `TEST-${id}`, grade_level: '3',
  section: 'Rosal', school_year: '2026-2027', status: 'active', advisers: ['Al Cruz'], ...extra,
})
const ITEMS = [
  learner(1, 'Andrea', 'Mendoza', { journey: journey('findings', 'needs_check', { key: 'check_findings', to: '/learners/1/assessments/8/check' }) }),
  learner(2, 'Ben', 'Cruz', { journey: journey('report', 'in_progress'), advisers: [] }),
  learner(3, 'Carlo', 'Perez', { journey: journey('tracking', 'needs_check') }),
  learner(4, 'Dana', 'Reyes', { journey: journey(null, 'done') }),
  learner(5, 'Eva', 'Santos', { journey: journey('iep', 'not_started'), status: 'transferred' }),
]
const open = (user = USERS.coordinator) => renderWithAuth(<LearnersPage />, { user })
const row = async (name) => (await screen.findByRole('link', { name: new RegExp(name) })).closest('tr')

describe('LearnersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    listLearners.mockResolvedValue({ data: { items: ITEMS, total: 5, needs_action: 1, advisers: [{ id: 9, name: 'Al Cruz' }] } })
  })

  it('shows where each learner is, the status in words and one next step', async () => {
    open()
    const andrea = within(await row('Mendoza, Andrea'))
    expect(andrea.getByText('2 · Findings')).toBeInTheDocument()
    expect(andrea.getByText('Needs your check')).toBeInTheDocument()
    expect(andrea.getByRole('link', { name: /^Check findings.*Andrea Mendoza$/ })).toHaveAttribute('href', '/learners/1/assessments/8/check')
    const ben = within(await row('Cruz, Ben'))
    expect(ben.getByText('Reading…')).toBeInTheDocument()
    expect(ben.getByText('No adviser yet')).toBeInTheDocument()
    expect(ben.getByText('Nothing to do')).toBeInTheDocument()
    expect(within(await row('Perez, Carlo')).getByText('With the teacher')).toBeInTheDocument()
    expect(within(await row('Reyes, Dana')).getByText('Up to date')).toBeInTheDocument()
    expect(within(await row('Santos, Eva')).getByText('Transferred')).toBeInTheDocument()
    expect(screen.getByText('1 needs something from you')).toBeInTheDocument()
  })

  it('asks for active learners that need me first, then applies the filters', async () => {
    const user = userEvent.setup()
    open()
    await waitFor(() => expect(listLearners).toHaveBeenLastCalledWith({ status: 'active', sort: 'needs_action', offset: 0, limit: 25 }))
    await user.selectOptions(await screen.findByLabelText('Filter by step'), 'goals')
    await user.selectOptions(screen.getByLabelText('Filter by adviser'), 'Al Cruz')
    await user.type(screen.getByLabelText('Search learners'), 'TEST-1')
    await user.selectOptions(screen.getByLabelText('Sort by'), 'Name')
    await waitFor(() => expect(listLearners).toHaveBeenLastCalledWith(
      { status: 'active', step: 'goals', adviser: '9', search: 'TEST-1', sort: 'name', offset: 0, limit: 25 }))
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    await waitFor(() => expect(listLearners).toHaveBeenLastCalledWith({ status: 'active', sort: 'name', offset: 0, limit: 25 }))
  })

  it('opens already filtered by the step in the address (links from the home page)', async () => {
    renderWithAuth(<LearnersPage />, { user: USERS.coordinator, route: '/learners?step=iep' })
    await waitFor(() => expect(listLearners).toHaveBeenLastCalledWith({ status: 'active', step: 'iep', sort: 'needs_action', offset: 0, limit: 25 }))
    expect(screen.getByLabelText('Filter by step')).toHaveValue('iep')
  })

  it('has no next steps and no add button for the School Head', async () => {
    open(USERS.head)
    expect(await screen.findByText('Mendoza, Andrea')).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Next step' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Add a learner/ })).not.toBeInTheDocument()
    expect(listLearners).toHaveBeenLastCalledWith(expect.objectContaining({ sort: 'name' }))
  })
})
