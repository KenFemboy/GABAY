import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { addLink, confirmLink, createEntry, getActiveIep, getEntry, listEntries, suggestPreview, updateEntry } from '../../api/ilawApi'
import { getLearner } from '../../api/learnersApi'
import { createProgress, listProgress } from '../../api/progressApi'
import { createTemplate, deleteTemplate, listTemplates, updateTemplate } from '../../api/templatesApi'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import { waitingDrafts } from './drafts'
import QuickLogPage from './QuickLogPage'

vi.mock('../../api/ilawApi', () => ({
  addLink: vi.fn(), confirmLink: vi.fn(), createEntry: vi.fn(), getActiveIep: vi.fn(), getEntry: vi.fn(), listEntries: vi.fn(), suggestPreview: vi.fn(), updateEntry: vi.fn(),
}))
vi.mock('../../api/learnersApi', () => ({ getLearner: vi.fn() }))
vi.mock('../../api/progressApi', () => ({ createProgress: vi.fn(), listProgress: vi.fn() }))
vi.mock('../../api/templatesApi', () => ({ createTemplate: vi.fn(), deleteTemplate: vi.fn(), listTemplates: vi.fn(), updateTemplate: vi.fn() }))
const toast = vi.hoisted(() => ({ show: vi.fn(), dismiss: vi.fn() }))
vi.mock('../../shared/toast/useToast', () => ({ default: () => toast }))

const GOALS = [
  { id: 11, statement: 'Will subtract two-digit numbers.', measurement_method: 'percent_accuracy', goal_code: 'MA-004', target_value: 80, domain: 'mathematics', skill_name: 'Addition and subtraction' },
  { id: 12, statement: 'Will greet a classmate.', measurement_method: 'trials', goal_code: null, target_value: 4, domain: 'behavior_social', skill_name: 'Greetings' },
  { id: 13, statement: 'Will wait for a turn.', measurement_method: 'rubric', goal_code: null, target_value: 4, domain: 'behavior_social', skill_name: null },
  { id: 14, statement: 'Will read for longer.', measurement_method: 'duration', goal_code: null, target_value: 10, domain: 'reading', skill_name: 'Fluency' },
]
const LAST = {
  id: 90, title: 'Subtraction with counters', description: 'Counters and number lines.', activity_date: '2026-12-10',
  alignments: [{ id: 1, iep_goal_id: 12, status: 'confirmed' }, { id: 2, iep_goal_id: 13, status: 'rejected' }, { id: 3, iep_goal_id: 99, status: 'confirmed' }],
}
const offline = () => Object.assign(new Error('Network Error'), { request: {} })
const refused = (message, details) => ({ response: { status: 422, data: { error: { code: 'invalid_progress', message, details } } } })

const open = (route = '/learners/5/log', user = USERS.teacher) => renderWithAuth(<QuickLogPage />, { user, route, path: '/learners/:learnerId/log' })
const block = (n) => within(screen.getByRole('group', { name: new RegExp(`^Goal ${n}`) }))
const tick = (name) => userEvent.click(screen.getByRole('checkbox', { name }))
const save = () => userEvent.click(screen.getByRole('button', { name: 'Save log' }))

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  getLearner.mockResolvedValue({ data: { id: 5, full_name: 'Elias Estrada' } })
  getActiveIep.mockResolvedValue({ data: { iep: { id: 2, start_date: '2026-06-01', end_date: '2099-05-31', goals: GOALS } } })
  listEntries.mockResolvedValue({ data: { items: [LAST, { ...LAST, id: 89 }, { ...LAST, id: 88, title: 'Turn-taking game' }] } })
  suggestPreview.mockResolvedValue({ data: { available: true, goals: [] } })
  createEntry.mockImplementation((_, body) => Promise.resolve({ data: { id: 70, ...body, alignments: [{ id: 501, iep_goal_id: 11, status: 'suggested' }] } }))
  listProgress.mockResolvedValue({ data: { items: [] } })
  for (const fn of [addLink, confirmLink, createProgress]) fn.mockResolvedValue({ data: {} })
  listTemplates.mockResolvedValue({ data: { items: [COUNTERS, { id: 2, title: 'Story time', description: '', skills: [] }], limit: 30 } })
})

const COUNTERS = {
  id: 1, title: 'Counters and turns', description: 'Subtract with counters, taking turns.',
  skills: [{ domain: 'mathematics', skill: 'addition and subtraction' }, { domain: 'behavior_social', skill: null }, { domain: 'reading', skill: 'Phonics' }],
}

describe('QuickLogPage', () => {
  it('saves one activity with a link and a progress record for every ticked goal', async () => {
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Turn-taking game' })) // recent chip
    expect(screen.getByRole('heading', { name: 'Log the week' })).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Note (optional)'), 'Calm today')
    await tick(/two-digit/)
    await tick(/greet a classmate/)
    await tick(/wait for a turn/)

    await userEvent.type(block(1).getByLabelText('Correct'), '6') // out of the 10 already shown
    await userEvent.click(block(2).getByRole('button', { name: 'One more' }))
    await userEvent.click(block(2).getByRole('button', { name: 'One more' }))
    expect(block(2).getByText('of 5')).toBeInTheDocument()
    await userEvent.click(block(3).getByRole('button', { name: '3' }))
    await save()

    expect(await screen.findByText('Saved: activity and progress for Goal 1, Goal 2, Goal 3.')).toBeInTheDocument()
    expect(createEntry).toHaveBeenCalledTimes(1)
    expect(createEntry.mock.calls[0]).toMatchObject(['5', { title: 'Turn-taking game', description: 'Turn-taking game', learner_response: null }])
    expect(confirmLink.mock.calls).toEqual([[501]]) // suggested by GABAY: confirmed
    expect(addLink.mock.calls).toEqual([[70, 12], [70, 13]]) // not suggested: linked by hand
    const records = createProgress.mock.calls.map(([, body]) => body)
    expect(records).toMatchObject([
      { iep_goal_id: 11, ilaw_entry_id: 70, evidence_type: 'probe', correct: 6, total: 10, note: 'Calm today' },
      { iep_goal_id: 12, ilaw_entry_id: 70, value: 2, out_of: 5 },
      { iep_goal_id: 13, ilaw_entry_id: 70, value: 3 },
    ])
    expect(waitingDrafts(USERS.teacher.id)).toEqual([])
  })

  it('shows the input that fits each goal', async () => {
    open('/learners/5/log?goal=14')
    expect(await screen.findByRole('checkbox', { name: /read for longer/ })).toBeChecked() // asked for in the link
    expect(block(4).getByLabelText('Minutes')).toBeInTheDocument()
    await tick(/two-digit/)
    await userEvent.click(block(1).getByRole('button', { name: 'Enter a percent' }))
    expect(block(1).getByLabelText('Percent correct')).toBeInTheDocument()
    await tick(/wait for a turn/)
    expect(block(3).getAllByRole('button').map((b) => b.textContent)).toEqual(['1', '2', '3', '4'])
  })

  it('lists suggested goals first with a label, and never ticks them itself', async () => {
    suggestPreview.mockResolvedValue({ data: { available: true, goals: [{ iep_goal_id: 13, strength: 'strong' }, { iep_goal_id: 12, strength: 'possible' }] } })
    open()
    await userEvent.type(await screen.findByLabelText('What did you do?'), 'Waiting for a turn in a board game')
    expect(await screen.findByText('Strong match', {}, { timeout: 2000 })).toBeInTheDocument()
    expect(screen.getAllByRole('checkbox').map((c) => c.id)).toEqual(['ql-goal-13', 'ql-goal-12', 'ql-goal-11', 'ql-goal-14'])
    expect(screen.getAllByRole('checkbox').every((c) => !c.checked)).toBe(true)
  })

  it('copies the title, description and confirmed goals of the last log', async () => {
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Same as last week' }))
    expect(screen.getByLabelText('What did you do?')).toHaveValue('Subtraction with counters')
    expect(screen.getByLabelText('Short description')).toHaveValue('Counters and number lines.')
    expect(screen.getAllByRole('checkbox', { checked: true }).map((c) => c.id)).toEqual(['ql-goal-12'])
  })

  it('fills the log from a template and ticks the goals with its skills', async () => {
    const user = userEvent.setup()
    open()
    await user.click(await screen.findByRole('button', { name: 'Use a template' }))
    const panel = screen.getByRole('dialog', { name: 'Your activity templates' })
    expect(within(panel).getByText('2 of 30 templates')).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Counters and turns' }))

    expect(screen.queryByRole('dialog', { name: 'Your activity templates' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('What did you do?')).toHaveValue('Counters and turns')
    expect(screen.getByLabelText('Short description')).toHaveValue('Subtract with counters, taking turns.')
    // Same area and skill (any case): goals 11 and 13. Reading "Phonics" is not in this IEP.
    expect(screen.getAllByRole('checkbox', { checked: true }).map((c) => c.id).sort()).toEqual(['ql-goal-11', 'ql-goal-13'])
    expect(toast.show).toHaveBeenCalledWith(expect.objectContaining({
      message: "Filled in from “Counters and turns”. 1 skill is not in this learner's IEP and was skipped.", actionLabel: 'Undo',
    }))
    toast.show.mock.calls[0][0].onAction()
    await waitFor(() => expect(screen.getByLabelText('What did you do?')).toHaveValue(''))
  })

  it('saves the activity and the skills of the ticked goals as a template', async () => {
    const user = userEvent.setup()
    createTemplate.mockResolvedValue({ data: { id: 3, title: 'Counting game' } })
    open()
    const keep = await screen.findByRole('button', { name: 'Save as a template' })
    expect(keep).toBeDisabled() // nothing written yet
    expect(keep).toHaveAccessibleDescription(/to use again with any learner/)
    await user.type(screen.getByLabelText('What did you do?'), 'Counting game')
    await tick(/two-digit/)
    await tick(/wait for a turn/)
    await user.click(keep)
    expect(createTemplate).toHaveBeenCalledWith({
      title: 'Counting game', description: '',
      skills: [{ domain: 'mathematics', skill: 'Addition and subtraction' }, { domain: 'behavior_social', skill: null }],
    })
    expect(toast.show).toHaveBeenCalledWith({ message: 'Saved as a template: “Counting game”.' })

    createTemplate.mockRejectedValueOnce({ response: { data: { error: { message: 'You have 30 templates, the most allowed. Delete one first.' } } } })
    await user.click(keep)
    expect(await screen.findByText('You have 30 templates, the most allowed. Delete one first.')).toBeInTheDocument()
  })

  it('renames and deletes templates from the list', async () => {
    const user = userEvent.setup()
    updateTemplate.mockResolvedValue({ data: { ...COUNTERS, title: 'Counters game' } })
    deleteTemplate.mockResolvedValue({})
    open()
    await user.click(await screen.findByRole('button', { name: 'Use a template' }))
    const panel = within(screen.getByRole('dialog', { name: 'Your activity templates' }))
    await user.click(await panel.findByRole('button', { name: 'Rename Counters and turns' }))
    const name = panel.getByLabelText('New name for “Counters and turns”')
    await user.clear(name)
    await user.type(name, 'Counters game{Enter}')
    expect(updateTemplate).toHaveBeenCalledWith(1, { title: 'Counters game' })
    expect(await panel.findByRole('button', { name: 'Counters game' })).toBeInTheDocument()

    await user.click(panel.getByRole('button', { name: 'Delete Story time' }))
    await user.click(within(screen.getByRole('alertdialog', { name: 'Delete “Story time”?' })).getByRole('button', { name: 'Delete' }))
    expect(deleteTemplate).toHaveBeenCalledWith(2)
    await waitFor(() => expect(panel.queryByRole('button', { name: 'Story time' })).not.toBeInTheDocument())
    expect(panel.getByText('1 of 30 templates')).toBeInTheDocument()
  })

  it('brings the draft back after a reload, for the same teacher only', async () => {
    const first = open()
    await userEvent.type(await screen.findByLabelText('What did you do?'), 'Counting game')
    await tick(/two-digit/)
    await userEvent.type(block(1).getByLabelText('Correct'), '4')
    first.unmount()

    const other = open('/learners/5/log', { ...USERS.teacher, id: 33 })
    expect(await screen.findByLabelText('What did you do?')).toHaveValue('')
    other.unmount()

    open()
    expect(await screen.findByText(/We kept what you typed/)).toBeInTheDocument()
    expect(screen.getByLabelText('What did you do?')).toHaveValue('Counting game')
    expect(screen.getByRole('checkbox', { name: /two-digit/ })).toBeChecked()
    expect(block(1).getByLabelText('Correct')).toHaveValue(4)
  })

  it('keeps everything typed when saving fails, and can try again', async () => {
    createEntry.mockRejectedValueOnce(offline())
    listEntries.mockImplementation((_, params) => Promise.resolve({ data: { items: params.from ? [] : [LAST] } }))
    open()
    await userEvent.type(await screen.findByLabelText('What did you do?'), 'Counting game')
    await tick(/two-digit/)
    await userEvent.type(block(1).getByLabelText('Correct'), '4')
    await save()
    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved yet. Try again.')
    expect(screen.getByLabelText('What did you do?')).toHaveValue('Counting game')
    expect(waitingDrafts(USERS.teacher.id)).toEqual([5])
    await save()
    expect(await screen.findByText(/Saved: activity and progress for Goal 1/)).toBeInTheDocument()
    expect(createProgress).toHaveBeenCalledTimes(1)
    expect(waitingDrafts(USERS.teacher.id)).toEqual([])
  })

  it('continues a half-saved log without saving anything twice', async () => {
    createProgress.mockResolvedValueOnce({ data: {} }).mockRejectedValueOnce(offline())
    open()
    await userEvent.type(await screen.findByLabelText('What did you do?'), 'Counting game')
    await tick(/two-digit/)
    await tick(/wait for a turn/)
    await userEvent.type(block(1).getByLabelText('Correct'), '4')
    await userEvent.click(block(3).getByRole('button', { name: '2' }))
    await save()
    expect(await screen.findByRole('alert')).toHaveTextContent('Already saved: Goal 1.')
    expect(screen.getByRole('checkbox', { name: /two-digit/ })).toBeDisabled()

    const entry = createEntry.mock.calls[0][1]
    getEntry.mockResolvedValue({ data: { id: 70, ...entry, alignments: [{ id: 501, iep_goal_id: 11, status: 'confirmed' }, { id: 502, iep_goal_id: 13, status: 'confirmed' }] } })
    listProgress.mockResolvedValue({ data: { items: [{ ilaw_entry_id: 70, iep_goal_id: 11 }, { ilaw_entry_id: 8, iep_goal_id: 13 }] } })
    await save()
    expect(await screen.findByText('Saved: activity and progress for Goal 1, Goal 3.')).toBeInTheDocument()
    expect(createEntry).toHaveBeenCalledTimes(1)
    expect(updateEntry).not.toHaveBeenCalled()
    expect(createProgress.mock.calls.map(([, b]) => b.iep_goal_id)).toEqual([11, 13, 13]) // goal 1 once; goal 3 failed, then saved
  })

  it('finds the activity again when the answer to the first save was lost', async () => {
    createEntry.mockRejectedValueOnce(offline())
    open()
    await userEvent.type(await screen.findByLabelText('What did you do?'), 'Counting game')
    await tick(/wait for a turn/)
    await userEvent.click(block(3).getByRole('button', { name: '2' }))
    await save()
    await screen.findByRole('alert')
    const entry = createEntry.mock.calls[0][1]
    listEntries.mockResolvedValue({ data: { items: [{ id: 71, ...entry, alignments: [] }] } })
    await save()
    await screen.findByText(/Saved: activity and progress for Goal 3/)
    expect(createEntry).toHaveBeenCalledTimes(1)
    expect(createProgress.mock.calls[0][1]).toMatchObject({ ilaw_entry_id: 71, value: 2 })
  })

  it('checks the form before sending anything', async () => {
    open()
    await screen.findByLabelText('What did you do?')
    await save()
    expect(screen.getByText('Write what you did.')).toBeInTheDocument()
    expect(screen.getByText('Tick at least one goal.')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('What did you do?'), 'Counting game')
    await tick(/two-digit/)
    await userEvent.type(block(1).getByLabelText('Correct'), '12')
    await save()
    expect(block(1).getByText('This cannot be more than 10.')).toBeInTheDocument()
    expect(createEntry).not.toHaveBeenCalled()
  })

  it('shows what the server refused next to that goal', async () => {
    createProgress.mockRejectedValue(refused('Check the highlighted fields.', [{ field: 'value', message: 'Enter a value > 0 and ≤ 480.' }]))
    open('/learners/5/log?goal=14')
    await userEvent.type(await screen.findByLabelText('What did you do?'), 'Quiet reading')
    await userEvent.type(block(4).getByLabelText('Minutes'), '12')
    await save()
    await waitFor(() => expect(block(4).getByText('Enter a value > 0 and ≤ 480.')).toBeInTheDocument())
  })

  it('explains when there is no finalized IEP yet', async () => {
    getActiveIep.mockResolvedValue({ data: { iep: null } })
    open()
    expect(await screen.findByText(/needs a finalized IEP/)).toBeInTheDocument()
  })
})
