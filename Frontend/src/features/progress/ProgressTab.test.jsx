import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { listEntries } from '../../api/ilawApi'
import { getGoalProgress } from '../../api/progressApi'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import ProgressTab from './ProgressTab'

vi.mock('../../api/ilawApi', () => ({ listEntries: vi.fn() }))
vi.mock('../../api/progressApi', () => ({ getGoalProgress: vi.fn(), createProgress: vi.fn(), deleteProgress: vi.fn() }))
vi.mock('./Timeline', () => ({ default: () => null }))

const record = (id, recorded_on, value, extra = {}) => ({ id, recorded_on, value, out_of: null, unit: 'trials', evidence_type: 'probe', note: null, ilaw_entry_id: null, ...extra })
const GOAL = {
  goal: { id: 31, number: 1, goal_code: 'RD-001', domain: 'reading', statement: 'Will read 8 of 10 CVC words.', target_unit: 'trials' },
  baseline_value: 4, target_value: 8, start_date: '2026-06-01', target_date: '2027-05-31', review_dates: [],
  status: { status: 'below_aim', latest: 7, expected: 7.5 }, aim_start: { date: '2026-06-01', value: 4 }, aim_end: { date: '2027-05-31', value: 8 },
  points: [record(1, '2026-10-05', 5, { out_of: 10 }), record(2, '2026-11-09', 6, { out_of: 10 }), record(3, '2026-12-07', 7, { out_of: 10, ilaw_entry_id: 90, note: 'Calm and focused' })],
  other: [record(4, '2026-11-20', 82, { evidence_type: 'grade', unit: 'grade', subject: 'English', grading_period: 'Q2' })],
}
const open = (user = USERS.teacher) => renderWithAuth(<ProgressTab learner={{ id: 5, school_year: '2026-2027' }} />, { user })

describe('ProgressTab', () => {
  beforeEach(() => {
    getGoalProgress.mockResolvedValue({ data: { iep_id: 2, iep_version: 1, goals: [GOAL] } })
    listEntries.mockResolvedValue({ data: { items: [{ id: 90, title: 'Small group reading' }] } })
  })

  it('shows started, now and target, the status in words, and the recent records newest first', async () => {
    open()
    const tile = async (name) => (await screen.findByText(name, { selector: 'dt' })).nextSibling
    expect(await tile('Started at')).toHaveTextContent('4 trials')
    expect(await tile('Now')).toHaveTextContent('7 trials')
    expect(await tile('Target')).toHaveTextContent('8 trials')
    expect(screen.getByText('Falling behind')).toBeInTheDocument()
    const recent = within(screen.getByRole('heading', { name: 'Recent records' }).parentElement).getAllByRole('listitem').map((li) => li.textContent)
    expect(recent).toEqual([
      '7 of 10 · Small group readingCalm and focusedDec 7', 'Q2 grade · English 82Nov 20', '6 of 10 · Data probeNov 9', '5 of 10 · Data probeOct 5',
    ])
  })

  it('opens the quick log with this goal ticked', async () => {
    open()
    expect(await screen.findByRole('link', { name: 'Log progress for this goal' })).toHaveAttribute('href', '/learners/5/log?goal=31')
  })

  it('is read-only for the School Head', async () => {
    open(USERS.head)
    expect(await screen.findByText('Recent records')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Log/ })).not.toBeInTheDocument()
  })
})
