import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { activateGoal, createGoal, getGoal, getIndexStatus, getTaxonomy, listAllGoals } from '../../api/goalsApi'
import { getAppSettings } from '../../api/settingsApi'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import GoalBankPage from './GoalBankPage'

vi.mock('../../api/goalsApi', () => ({
  activateGoal: vi.fn(), archiveGoal: vi.fn(), createGoal: vi.fn(), deleteGoal: vi.fn(), getGoal: vi.fn(), getIndexStatus: vi.fn(),
  getTaxonomy: vi.fn(), listAllGoals: vi.fn(), reindexGoals: vi.fn(), searchGoals: vi.fn(), updateGoal: vi.fn(),
}))
vi.mock('../../api/auditApi', () => ({ getRecordHistory: vi.fn() }))
vi.mock('../../api/settingsApi', () => ({ getAppSettings: vi.fn() }))

const READING = { id: 1, name: 'Reading', code: 'reading', is_active: true, skills: [{ id: 11, name: 'Decoding', is_active: true }] }
const COMMUNICATION = { id: 2, name: 'Communication', code: 'communication', is_active: true, skills: [{ id: 21, name: 'Following directions', is_active: true }] }
const goal = (id, area, status, statement, version = {}) => ({
  id, code: `G-00${id}`, status, in_use: false, created_by_name: 'Maria Reyes',
  current_version: {
    id: id * 10, version_number: 1, domain: area, skill: area.skills[0], statement, measurement_method: 'trials', target_value: 8, target_unit: 'count',
    criterion: null, grade_band: 'K-3', usage_count: 0, used_in_ieps: 0, ...version,
  },
})
const GOALS = [
  goal(1, READING, 'active', 'Given 10 CVC words, the learner will read 8 of 10.', { usage_count: 6, used_in_ieps: 4 }),
  goal(2, READING, 'draft', 'Given a short story, the learner will name 2 characters.'),
  goal(3, COMMUNICATION, 'active', 'During routines, the learner will follow 2-step directions.', { grade_band: 'any' }),
  goal(4, COMMUNICATION, 'archived', 'The learner will greet a classmate 3 times.'),
]
const open = (user = USERS.coordinator) => renderWithAuth(<GoalBankPage />, { user })

describe('GoalBankPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getTaxonomy.mockResolvedValue({ data: { domains: [READING, COMMUNICATION, { id: 3, name: 'Motor skills', is_active: true, skills: [] }] } })
    listAllGoals.mockResolvedValue(GOALS)
    getIndexStatus.mockResolvedValue({ data: { active_goals: 2, indexed: 2, missing_or_stale: 0 } })
    getAppSettings.mockResolvedValue({ data: { goal_review_second_person: true } })
  })

  it('counts what each area and each status would show', async () => {
    open()
    expect(await screen.findByText(/follow 2-step directions/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'All areas 2' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('button', { name: /Motor skills/ })).not.toBeInTheDocument() // no goals there at all
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Active 2', 'Waiting for review 1', 'Archived 1'])

    await userEvent.click(screen.getByRole('button', { name: 'Reading 1' }))
    expect(screen.getByRole('button', { name: 'Reading 1' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Active 1', 'Waiting for review 1', 'Archived 0'])
    expect(screen.queryByText(/follow 2-step directions/)).not.toBeInTheDocument()
    expect(screen.getByText('Measured by: Trials (e.g. 4 of 5) · Grades K–3 · used in 4 IEPs · G-001')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('tab', { name: 'Waiting for review 1' }))
    expect(screen.getByText(/name 2 characters/)).toBeInTheDocument()
    expect(screen.getByText(/not in an IEP yet/)).toBeInTheDocument()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Archived 0' })).toHaveFocus()
    expect(screen.getByText('No goals match these filters.')).toBeInTheDocument()
  })

  it('offers the spreadsheet import to the Coordinator, and shows what was just imported', async () => {
    renderWithAuth(<GoalBankPage />, { user: USERS.coordinator, route: { pathname: '/goals', state: { imported: 3 } }, path: '/goals' })
    expect(await screen.findByText('3 goals imported. They are waiting for review.')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Waiting for review 1' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('link', { name: 'Import from a spreadsheet' })).toHaveAttribute('href', '/goals/import')
  })

  it('says who wrote each goal waiting for review, and offers Activate only to another Coordinator', async () => {
    const user = userEvent.setup()
    listAllGoals.mockResolvedValue([
      ...GOALS,
      { ...goal(5, READING, 'draft', 'Given picture cards, the learner will name 8 of 10 objects.'), created_by_name: 'Ana Cruz', can_activate: true },
    ])
    activateGoal.mockResolvedValue({ data: {} })
    open()
    await user.click(await screen.findByRole('tab', { name: 'Waiting for review 2' }))
    const [mine, theirs] = screen.getAllByRole('listitem').filter((li) => li.textContent.includes('Written by'))
    expect(mine).toHaveTextContent('Written by Maria Reyes · Another Coordinator activates this goal.')
    expect(within(mine).queryByRole('button', { name: /^Activate/ })).not.toBeInTheDocument()
    expect(theirs).toHaveTextContent('Written by Ana Cruz')
    expect(screen.queryByText(/without a second check/)).not.toBeInTheDocument()

    await user.click(within(theirs).getByRole('button', { name: 'Activate goal G-005' }))
    expect(activateGoal).toHaveBeenCalledWith(5)
    expect(await screen.findByText('Goal G-005 activated. GABAY can suggest it now.')).toBeInTheDocument()
    expect(listAllGoals).toHaveBeenCalledTimes(2) // the list is loaded again
  })

  it('notes quietly when goals are activated without a second check', async () => {
    getAppSettings.mockResolvedValue({ data: { goal_review_second_person: false } })
    open()
    expect(await screen.findByText(/Goals are activated without a second check/)).toBeInTheDocument()
  })

  it('searches the text and the code', async () => {
    open()
    await screen.findByText(/follow 2-step directions/)
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search goals' }), 'g-003')
    expect(screen.queryByText(/CVC words/)).not.toBeInTheDocument()
    expect(screen.getByText('Showing 1 of 1')).toBeInTheDocument()
  })

  it('gives other readers the active goals, without tabs or buttons to change them', async () => {
    listAllGoals.mockResolvedValue(GOALS.filter((g) => g.status === 'active'))
    open(USERS.teacher)
    await screen.findByText(/follow 2-step directions/)
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Write a goal' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Import from a spreadsheet' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Edit goal/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Details of goal G-001' })).toBeInTheDocument()
  })

  it('writes a goal in four parts and saves one sentence', async () => {
    createGoal.mockResolvedValue({ data: { id: 9, code: 'RD-009' } })
    open()
    await screen.findByText(/follow 2-step directions/)
    await userEvent.click(screen.getByRole('button', { name: 'Write a goal' }))
    const panel = screen.getByRole('region', { name: 'Write a goal' })
    const preview = () => within(panel).getByText('Preview').nextSibling
    expect(preview()).toHaveTextContent('[condition], the learner will [what they do], [how well], [time frame].')

    await userEvent.type(within(panel).getByLabelText(/^1 · When or with what/), 'given 10 picture cards')
    await userEvent.type(within(panel).getByLabelText(/^2 · The learner will/), 'name each one')
    await userEvent.type(within(panel).getByLabelText(/^3 · How well/), '8 of 10 correctly')
    expect(preview()).toHaveTextContent('Given 10 picture cards, the learner will name each one, 8 of 10 correctly, [time frame].')
    expect(within(preview()).getByText('[time frame]').tagName).toBe('MARK')

    await userEvent.click(within(panel).getByRole('button', { name: 'Send for review' }))
    expect(createGoal).not.toHaveBeenCalled()
    const time = within(panel).getByLabelText(/^4 · For how long/)
    expect(time).toHaveFocus()
    expect(time).toHaveAccessibleDescription('Fill in this part.')

    await userEvent.type(time, 'in 3 sessions in a row')
    await userEvent.selectOptions(within(panel).getByLabelText('Area'), 'Reading')
    await userEvent.selectOptions(within(panel).getByLabelText('Skill'), 'Decoding')
    await userEvent.type(within(panel).getByLabelText('Target number'), '8')
    await userEvent.selectOptions(within(panel).getByLabelText('Unit'), 'times')
    expect(within(panel).getByText('A second person checks new goals before GABAY can suggest them.')).toBeInTheDocument()
    await userEvent.click(within(panel).getByRole('button', { name: 'Send for review' }))
    await waitFor(() => expect(createGoal).toHaveBeenCalledWith({
      domain_id: 1, skill_id: 11, statement: 'Given 10 picture cards, the learner will name each one, 8 of 10 correctly, in 3 sessions in a row.',
      measurement_method: 'percent_accuracy', target_value: 8, target_unit: 'count', criterion: null, grade_band: 'any', change_note: null,
    }))
    expect(await screen.findByText(/Goal RD-009 is waiting for review/)).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Waiting for review/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('button', { name: 'Write a goal' })).toHaveFocus()
  })

  it('edits an existing goal as one sentence', async () => {
    getGoal.mockResolvedValue({ data: { ...GOALS[0], versions: [GOALS[0].current_version], indexed: true } })
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Edit goal G-001' }))
    const dialog = screen.getByRole('dialog')
    expect(await within(dialog).findByLabelText('Goal statement')).toHaveValue(GOALS[0].current_version.statement)
    expect(within(dialog).queryByLabelText(/^1 · When or with what/)).not.toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Save changes' })).toBeInTheDocument()
  })
})
