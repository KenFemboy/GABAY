import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { getActiveIep, listEntries, quickLog } from '../../api/ilawApi'
import { getLearner } from '../../api/learnersApi'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import QuickLogPage from './QuickLogPage'

vi.mock('../../api/ilawApi', () => ({ getActiveIep: vi.fn(), listEntries: vi.fn(), quickLog: vi.fn() }))
vi.mock('../../api/learnersApi', () => ({ getLearner: vi.fn() }))

const GOALS = [
  { id: 11, statement: 'Will subtract two-digit numbers.', measurement_method: 'percent_accuracy', goal_code: 'MA-004' },
  { id: 12, statement: 'Will greet a classmate.', measurement_method: 'trials', goal_code: null },
]

function open() {
  return renderWithAuth(<QuickLogPage />, { user: USERS.teacher, route: '/learners/5/log', path: '/learners/:learnerId/log' })
}

describe('QuickLogPage', () => {
  beforeEach(() => {
    getLearner.mockResolvedValue({ data: { id: 5, full_name: 'Elias Estrada' } })
    getActiveIep.mockResolvedValue({ data: { iep: { id: 2, start_date: '2026-06-01', end_date: '2027-05-31', goals: GOALS } } })
    listEntries.mockResolvedValue({ data: { items: [{ title: 'Subtraction with counters' }, { title: 'Subtraction with counters' }, { title: 'Turn-taking game' }] } })
  })

  it('saves the activity and progress in one go', async () => {
    quickLog.mockResolvedValue({ data: {} })
    open()
    expect(await screen.findByRole('heading', { name: 'Log the week' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Subtraction with counters' }))  // recent chip
    await userEvent.type(screen.getByLabelText('Correct'), '6')
    await userEvent.type(screen.getByLabelText('Total'), '10')
    await userEvent.click(screen.getByRole('button', { name: 'Save log' }))
    await waitFor(() => expect(quickLog).toHaveBeenCalled())
    const [learnerId, body] = quickLog.mock.calls[0]
    expect(learnerId).toBe('5')
    expect(body).toMatchObject({ title: 'Subtraction with counters', iep_goal_id: 11, correct: 6, total: 10 })
    expect(await screen.findByText(/Saved: activity and progress for MA-004/)).toBeInTheDocument()
  })

  it('shows the input that fits the goal', async () => {
    open()
    await userEvent.click(await screen.findByRole('radio', { name: /Will greet a classmate/ }))
    expect(screen.getByLabelText('Successful trials')).toBeInTheDocument()
    expect(screen.getByLabelText('Out of (trials given)')).toBeInTheDocument()
    expect(screen.queryByLabelText('Correct')).not.toBeInTheDocument()
  })

  it('keeps everything typed when saving fails', async () => {
    quickLog.mockRejectedValue({ response: { data: { error: { message: 'Check the highlighted fields.',
      details: [{ field: 'value', message: 'Enter a value ≥ 0 and ≤ 100.' }] } } } })
    open()
    await userEvent.type(await screen.findByLabelText('What did you do?'), 'Counting game')
    await userEvent.click(screen.getByRole('button', { name: 'Save log' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved yet')
    expect(screen.getByLabelText('What did you do?')).toHaveValue('Counting game')
  })

  it('explains when there is no finalized IEP yet', async () => {
    getActiveIep.mockResolvedValue({ data: { iep: null } })
    open()
    expect(await screen.findByText(/needs a finalized IEP/)).toBeInTheDocument()
  })
})
