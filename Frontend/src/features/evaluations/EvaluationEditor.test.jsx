import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { finalizeEvaluation, getEvaluation, updateEvaluation } from '../../api/evaluationsApi'
import { getGoalProgress } from '../../api/progressApi'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import EvaluationEditorPage from './EvaluationEditor'

vi.mock('../../api/evaluationsApi', () => ({
  getEvaluation: vi.fn(), updateEvaluation: vi.fn(), finalizeEvaluation: vi.fn(), discardEvaluation: vi.fn(),
}))
vi.mock('../../api/progressApi', () => ({ getGoalProgress: vi.fn() }))
vi.mock('../../shared/components/HistoryPanel', () => ({ default: () => null }))

const evaluation = (overrides = {}) => ({
  id: 7, learner_id: 5, school_year: '2026-2027', status: 'draft', source: 'manual', read_only: false,
  model: null, prompt_version: null, evidence_ids: ['G1', 'P1'], evidence_snapshot: { goals: [], progress: [] },
  validation_warnings: [], generation_error: null, created_at: '2026-11-20T03:00:00Z', created_by_name: 'Cora',
  finalized_at: null, finalized_by_name: null,
  content: { summary: '', summary_evidence_ids: [], strengths: [], recommendations: [],
    goals: [{ iep_goal_id: 11, rating: 'progressing', narrative: 'Baseline 30%. [Describe the learner\'s progress here.]', evidence_ids: ['G1'] }] },
  ...overrides,
})

function open(user = USERS.coordinator) {
  return renderWithAuth(<EvaluationEditorPage />, { user, route: '/learners/5/evaluations/7',
    path: '/learners/:learnerId/evaluations/:evaluationId' })
}

describe('EvaluationEditor', () => {
  beforeEach(() => {
    getGoalProgress.mockResolvedValue({ data: { goals: [{ goal: { id: 11, number: 1, statement: 'Will subtract.' },
      status: { status: 'on_track' } }] } })
  })

  it('saves edited sections automatically', async () => {
    getEvaluation.mockResolvedValue({ data: evaluation() })
    updateEvaluation.mockImplementation((id, payload) => Promise.resolve({ data: evaluation({ content: { ...payload, summary_evidence_ids: [] } }) }))
    open()
    const summary = await screen.findByLabelText('Overall summary')
    expect(screen.getByText('Computed progress status: on track')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()  // Stage 16: autosave
    await userEvent.type(summary, 'A good year overall.')
    await userEvent.selectOptions(screen.getByLabelText('Rating for goal 1'), 'met')
    await waitFor(() => expect(updateEvaluation).toHaveBeenCalled(), { timeout: 3000 })
    expect(updateEvaluation).toHaveBeenCalledTimes(1)  // one save after typing stops, none on load
    const [id, payload] = updateEvaluation.mock.calls[0]
    expect(id).toBe(7)
    expect(payload.summary).toBe('A good year overall.')
    expect(payload.goals[0]).toMatchObject({ iep_goal_id: 11, rating: 'met' })
    await waitFor(() => expect(screen.getByText(/Saved/)).toBeInTheDocument())
  })

  it('shows field errors when finalizing an incomplete draft', async () => {
    getEvaluation.mockResolvedValue({ data: evaluation() })
    finalizeEvaluation.mockRejectedValue({ response: { data: { error: { message: 'The evaluation is not complete yet.',
      details: [{ field: 'goals.0.narrative', message: 'Complete the narrative for goal 1.' }] } } } })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Finalize' }))
    expect(await screen.findByText('Complete the narrative for goal 1.')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('The evaluation is not complete yet.')
  })

  it('is read-only once finalized', async () => {
    getEvaluation.mockResolvedValue({ data: evaluation({ status: 'finalized', read_only: true,
      finalized_at: '2026-11-21T03:00:00Z', finalized_by_name: 'Cora' }) })
    open()
    expect(await screen.findByLabelText('Overall summary')).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Finalize' })).not.toBeInTheDocument()
  })

  it('lets a Teacher edit but not finalize, and the School Head only read', async () => {
    getEvaluation.mockResolvedValue({ data: evaluation() })
    const { unmount } = open(USERS.teacher)
    expect(await screen.findByLabelText('Overall summary')).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Finalize' })).not.toBeInTheDocument()
    unmount()
    open(USERS.head)
    expect(await screen.findByLabelText('Overall summary')).toBeDisabled()
  })

  it('explains an AI fallback', async () => {
    getEvaluation.mockResolvedValue({ data: evaluation({ source: 'ai', model: 'gpt-test', prompt_version: 'v1' }) })
    open()
    expect(await screen.findByText(/This draft was written by AI from de-identified evidence/)).toBeInTheDocument()
    expect(screen.getByText('gpt-test')).toBeInTheDocument()
  })
})
