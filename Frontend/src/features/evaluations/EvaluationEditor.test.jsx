import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { discardEvaluation, downloadEvaluation, finalizeEvaluation, getEvaluation, updateEvaluation } from '../../api/evaluationsApi'
import { getLearner } from '../../api/learnersApi'
import { getGoalProgress } from '../../api/progressApi'
import { getConfigStatus } from '../../api/systemApi'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import EvaluationEditorPage from './EvaluationEditor'

vi.mock('../../api/evaluationsApi', () => ({
  getEvaluation: vi.fn(), updateEvaluation: vi.fn(), finalizeEvaluation: vi.fn(), discardEvaluation: vi.fn(), downloadEvaluation: vi.fn(),
}))
vi.mock('../../api/learnersApi', () => ({ getLearner: vi.fn() }))
vi.mock('../../api/progressApi', () => ({ getGoalProgress: vi.fn() }))
vi.mock('../../api/systemApi', () => ({ getConfigStatus: vi.fn() }))
vi.mock('../../shared/components/HistoryPanel', () => ({ default: () => null }))

const goalFacts = (id, overrides = {}) => ({
  id, domain: 'reading', statement: `Statement ${id}`, unit: 'count', baseline_value: 4, target_value: 8, computed_status: 'met', data_points: 2,
  first_point: { week: 2, value: 5 }, last_point: { week: 20, value: 8 }, linked_activities: 0, ...overrides,
})
const SNAPSHOT = {
  goals: [goalFacts('G1'), goalFacts('G2', { domain: 'behavior_social', data_points: 0, first_point: null, last_point: null, computed_status: 'no_data' })],
  progress: [
    { id: 'P21', goal: 'G1', type: 'probe', week: 2, value: 5, out_of: 10, unit: 'count', note: 'Needed picture support' },
    { id: 'P22', goal: 'G1', type: 'probe', week: 20, value: 8, out_of: 10, unit: 'count', note: null },
  ],
  observations: [], activities: [], findings: [], grades: [{ id: 'R9', subject: 'Reading', period: 'Q1', value: 82 }],
}
const WRITTEN = 'Liza reached her reading target in February and kept it.'
const evaluation = (overrides = {}, content = {}) => ({
  id: 7, learner_id: 5, school_year: '2026-2027', status: 'draft', source: 'manual', read_only: false,
  model: null, prompt_version: null, evidence_ids: ['G1', 'G2', 'P21', 'P22'], evidence_snapshot: SNAPSHOT,
  validation_warnings: [], generation_error: null, created_at: '2026-11-20T03:00:00Z', created_by_name: 'Cora',
  finalized_at: null, finalized_by_name: null,
  content: { summary: '', strengths: [], recommendations: [],
    goals: [
      { iep_goal_id: 11, rating: 'progressing', narrative: "Baseline: 4. [Describe the learner's progress here.]", evidence_ids: ['G1'] },
      { iep_goal_id: 12, rating: 'insufficient_evidence', narrative: "No progress data was recorded for this goal. [Describe the learner's progress here.]", evidence_ids: ['G2'] },
    ], ...content },
  ...overrides,
})
const finished = (overrides) => evaluation(overrides, { summary: 'Liza met both of her goals this year.',
  goals: [{ iep_goal_id: 11, rating: 'met', narrative: WRITTEN, evidence_ids: ['G1'] }, { iep_goal_id: 12, rating: 'met', narrative: WRITTEN, evidence_ids: ['G2'] }] })
const record = (id, recorded_on, value) => ({ id, recorded_on, value, out_of: 10, unit: 'count', evidence_type: 'probe' })

const open = (user = USERS.coordinator) => renderWithAuth(<EvaluationEditorPage />, {
  user, route: '/learners/5/evaluations/7', path: '/learners/:learnerId/evaluations/:evaluationId', extraRoutes: null,
})
const finalizeButton = () => screen.getByRole('button', { name: 'Finalize evaluation' })

describe('EvaluationEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getLearner.mockResolvedValue({ data: { id: 5, first_name: 'Liza', full_name: 'Liza Torres' } })
    getConfigStatus.mockResolvedValue({ data: { evaluation_ai: { enabled: false, configured: true } } })
    getGoalProgress.mockResolvedValue({ data: { goals: [
      { goal: { id: 11, number: 1, statement: 'Will read words.' }, points: [record(21, '2026-08-03', 5), record(22, '2027-02-09', 8)], other: [] },
      { goal: { id: 12, number: 2, statement: 'Will wait for a turn.' }, points: [], other: [] },
    ] } })
    updateEvaluation.mockImplementation((id, payload) => Promise.resolve({ data: evaluation({}, payload) }))
  })

  it('saves edited sections automatically', async () => {
    getEvaluation.mockResolvedValue({ data: evaluation() })
    open()
    const summary = await screen.findByLabelText('Overall summary')
    await userEvent.type(summary, 'A good year overall.')
    await userEvent.selectOptions(screen.getByLabelText('Rating for goal 1'), 'met')
    await waitFor(() => expect(updateEvaluation).toHaveBeenCalled(), { timeout: 3000 })
    expect(updateEvaluation).toHaveBeenCalledTimes(1) // one save after typing stops, none on load
    const [id, payload] = updateEvaluation.mock.calls[0]
    expect(id).toBe(7)
    expect(payload.summary).toBe('A good year overall.')
    expect(payload.goals[0]).toMatchObject({ iep_goal_id: 11, rating: 'met' })
    await waitFor(() => expect(screen.getByText(/✓ Saved/)).toBeInTheDocument())
  })

  it('shows the numbers and the dated records behind a goal', async () => {
    getEvaluation.mockResolvedValue({ data: evaluation() })
    open()
    const goal = await screen.findByRole('region', { name: /^Goal 1 · / })
    expect(within(goal).getByText('Started at').nextSibling).toHaveTextContent('4')
    expect(within(goal).getByText('Ended at').nextSibling).toHaveTextContent('8')
    expect(within(goal).getByText('Target').nextSibling).toHaveTextContent('8')
    const chips = within(goal).getByRole('list', { name: 'Records behind Goal 1' })
    expect(within(chips).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Aug 3 · 5 of 10', 'Feb 9 · 8 of 10'])
    await userEvent.click(within(goal).getByRole('button', { name: 'Show what these records say' }))
    expect(within(goal).getByText('Aug 3 · Data probe · 5 of 10 · Needed picture support')).toBeInTheDocument()
    expect(screen.getByText(/GABAY started this draft from the year's records: 2 goals, 2 progress records, and 1 grade\./)).toBeInTheDocument()
  })

  it('leaves a goal with nothing logged to the teacher', async () => {
    getEvaluation.mockResolvedValue({ data: evaluation() })
    open()
    const goal = await screen.findByRole('region', { name: /^Goal 2 · / })
    expect(within(goal).getByText(/GABAY didn't write anything/)).toBeInTheDocument()
    const box = within(goal).getByLabelText('Narrative for goal 2')
    expect(box).toHaveValue('')
    expect(box).toHaveAttribute('placeholder', 'What did you see Liza do this year?')
    expect(box).toHaveAccessibleDescription(/No progress was logged/)
    expect(within(goal).queryByRole('list')).not.toBeInTheDocument()
  })

  it('finalizes only when the checklist is complete, after asking', async () => {
    getEvaluation.mockResolvedValue({ data: evaluation() })
    finalizeEvaluation.mockResolvedValue({ data: finished({ status: 'finalized', read_only: true, finalized_at: '2027-03-30T03:00:00Z', finalized_by_name: 'Cora' }) })
    open()
    await screen.findByLabelText('Overall summary')
    expect(finalizeButton()).toBeDisabled()
    expect(finalizeButton()).toHaveAccessibleDescription('Finish the checklist first')
    expect(screen.getByText('3 things left')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Goal 2 needs your words' }))
    expect(screen.getByLabelText('Narrative for goal 2')).toHaveFocus()
    await userEvent.paste(WRITTEN)
    await userEvent.click(screen.getByLabelText('Overall summary'))
    await userEvent.paste('Liza met both of her goals this year.')
    expect(screen.getByText('Goal 2 written')).toBeInTheDocument()
    expect(screen.getByText('1 thing left')).toBeInTheDocument()
    await userEvent.clear(screen.getByLabelText('Narrative for goal 1'))
    await userEvent.paste(WRITTEN)
    expect(screen.getByText('Goals 1 and 2 written')).toBeInTheDocument()
    expect(finalizeButton()).toBeEnabled()

    await userEvent.click(finalizeButton())
    const dialog = await screen.findByRole('alertdialog', { name: 'Finalize this evaluation?' })
    expect(updateEvaluation).toHaveBeenCalled() // the latest words are saved before asking
    await userEvent.click(within(dialog).getByRole('button', { name: 'Finalize evaluation' }))
    expect(await screen.findByText('Evaluation finalized.')).toBeInTheDocument()
    expect(screen.getByLabelText('Overall summary')).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Finalize evaluation' })).not.toBeInTheDocument()
  })

  it('shows field errors when the server finds the draft incomplete', async () => {
    getEvaluation.mockResolvedValue({ data: finished() })
    finalizeEvaluation.mockRejectedValue({ response: { data: { error: { message: 'The evaluation is not complete yet.',
      details: [{ field: 'goals.0.narrative', message: 'Complete the narrative for goal 1.' }] } } } })
    open()
    await screen.findByLabelText('Overall summary')
    await userEvent.click(finalizeButton())
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Finalize evaluation' }))
    expect(await screen.findByText('Complete the narrative for goal 1.')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('The evaluation is not complete yet.')
  })

  it('asks before discarding, and Cancel keeps the draft', async () => {
    getEvaluation.mockResolvedValue({ data: evaluation() })
    discardEvaluation.mockResolvedValue({})
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Discard draft' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(discardEvaluation).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Discard draft' }))
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Discard draft' }))
    await waitFor(() => expect(discardEvaluation).toHaveBeenCalledWith(7))
  })

  it('is read-only once finalized', async () => {
    getEvaluation.mockResolvedValue({ data: finished({ status: 'finalized', read_only: true,
      finalized_at: '2026-11-21T03:00:00Z', finalized_by_name: 'Cora' }) })
    open()
    expect(await screen.findByLabelText('Overall summary')).toBeDisabled()
    expect(screen.getByText('Finalized November 21, 2026 by Cora')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Finalize evaluation' })).not.toBeInTheDocument()
    expect(screen.queryByText('Ready to finalize?')).not.toBeInTheDocument()
  })

  it('downloads a finalized evaluation as Word, for the School Head too', async () => {
    const user = userEvent.setup()
    getEvaluation.mockResolvedValue({ data: evaluation() })
    const { unmount } = open()
    await screen.findByLabelText('Overall summary')
    expect(screen.queryByRole('button', { name: 'Download DOCX' })).not.toBeInTheDocument() // drafts are not downloaded
    unmount()

    getEvaluation.mockResolvedValue({ data: finished({ status: 'finalized', read_only: true, finalized_at: '2026-11-21T03:00:00Z', finalized_by_name: 'Cora' }) })
    downloadEvaluation.mockRejectedValueOnce({ response: { data: { error: { message: 'Finalize the evaluation before downloading it.' } } } })
    open(USERS.head)
    await user.click(await screen.findByRole('button', { name: 'Download DOCX' }))
    expect(downloadEvaluation).toHaveBeenCalledWith(7)
    expect(await screen.findByText('Finalize the evaluation before downloading it.')).toBeInTheDocument()
    downloadEvaluation.mockResolvedValueOnce()
    await user.click(screen.getByRole('button', { name: 'Download DOCX' }))
    await waitFor(() => expect(screen.queryByText('Finalize the evaluation before downloading it.')).not.toBeInTheDocument())
    expect(downloadEvaluation).toHaveBeenCalledTimes(2)
  })

  it('lets a Teacher edit but not finalize, and the School Head only read', async () => {
    getEvaluation.mockResolvedValue({ data: evaluation() })
    const { unmount } = open(USERS.teacher)
    expect(await screen.findByLabelText('Overall summary')).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Finalize evaluation' })).not.toBeInTheDocument()
    expect(screen.getByText('The SNED Coordinator finalizes the evaluation.')).toBeInTheDocument()
    unmount()
    open(USERS.head)
    expect(await screen.findByLabelText('Overall summary')).toBeDisabled()
    expect(screen.queryByText('Ready to finalize?')).not.toBeInTheDocument()
  })

  it('says whether AI can write here, and marks every AI paragraph', async () => {
    getEvaluation.mockResolvedValue({ data: evaluation() })
    const { unmount } = open()
    const card = await screen.findByRole('region', { name: 'Write with AI' })
    expect(card).toHaveTextContent('Off for now. It turns on after it has been checked for accuracy.')
    expect(screen.queryByText(/^AI draft/)).not.toBeInTheDocument()
    unmount()

    getEvaluation.mockResolvedValue({ data: evaluation({ source: 'ai', model: 'gpt-test', prompt_version: 'v1' }, {
      summary: 'Liza met one goal.', summary_evidence_ids: ['P22'],
      strengths: [{ text: 'Reads with confidence.', evidence_ids: ['P22'] }, { text: 'Added by the teacher.', evidence_ids: [] }] }) })
    open()
    expect(await screen.findByText(/AI wrote this draft from the year's records, without names/)).toBeInTheDocument()
    // Summary, two goals and the strength the AI wrote; not the one a person added.
    expect(screen.getAllByText('AI draft – check before finalizing')).toHaveLength(4)
    expect(screen.getByText(/gpt-test/)).toBeInTheDocument()
  })
})
