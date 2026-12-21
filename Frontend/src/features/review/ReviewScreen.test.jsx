import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { getAssessment, getOcr } from '../../api/assessmentApi'
import { approveExtraction, getExtraction, listExtractions } from '../../api/extractionApi'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import ReviewScreenPage from './ReviewScreen'

vi.mock('../../api/assessmentApi', () => ({ getAssessment: vi.fn(), getOcr: vi.fn(), getDocumentUrl: vi.fn(() => new Promise(() => {})), updateOcrPage: vi.fn() }))
vi.mock('../../api/extractionApi', () => ({
  listExtractions: vi.fn(), getExtraction: vi.fn(), approveExtraction: vi.fn(), addFinding: vi.fn(), updateFinding: vi.fn(),
  deleteFinding: vi.fn(), runExtraction: vi.fn(), refreshExtraction: vi.fn(), copyExtraction: vi.fn(),
}))
vi.mock('../../shared/components/HistoryPanel', () => ({ default: () => null }))

const version = {
  id: 9, status: 'draft', is_stale: false,
  findings: [
    { id: 1, category: 'strength', domain: 'reading', text: 'Recognizes all letters.', source_page: 1, origin: 'extracted' },
    { id: 2, category: 'need', domain: 'motor', text: 'Holds a pencil with a fist grip.', source_page: 2, origin: 'extracted' },
  ],
}

function open(user = USERS.coordinator) {
  return renderWithAuth(<ReviewScreenPage />, {
    user, route: '/learners/5/assessments/3/check', path: '/learners/:learnerId/assessments/:assessmentId/check',
    extraRoutes: <Route element={<p>Goals page</p>} path="/learners/:learnerId/goals" />,
  })
}

describe('ReviewScreen', () => {
  beforeEach(() => {
    getAssessment.mockResolvedValue({ data: { id: 3, learner_id: 5, processing_status: 'needs_review', assessment_type: 'formal',
      assessment_date: '2026-11-20', assessor: 'Psychologist', ocr_error: null,
      document: { original_filename: 'report.pdf', mime_type: 'application/pdf' } } })
    getOcr.mockResolvedValue({ data: { summary: { review_confidence: 70 }, pages: [
      { page_number: 1, status: 'ok', source: 'ocr', confidence: 95, raw_text: 'Page one', reviewed_text: null },
      { page_number: 2, status: 'ok', source: 'ocr', confidence: 52, raw_text: 'Page two', reviewed_text: null },
    ] } })
    listExtractions.mockResolvedValue({ data: { items: [{ id: 9, status: 'draft' }] } })
    getExtraction.mockResolvedValue({ data: version })
  })

  it('shows the report and the findings, highlighting only what needs a check', async () => {
    open()
    expect(await screen.findByRole('heading', { name: 'Check what GABAY found' })).toBeInTheDocument()
    expect(screen.getByText('! 1 item to check')).toBeInTheDocument()
    expect(screen.getByText('From a page that was hard to read.')).toBeInTheDocument()
    // Opens on the hard page, with its text ready to fix.
    expect(screen.getByRole('button', { name: 'Page 2, hard to read' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByLabelText('Text GABAY read on page 2')).toHaveValue('Page two')
    // No machinery words.
    expect(document.body.textContent).not.toMatch(/OCR|extraction|confidence/i)
  })

  it('jumps the report to the page a finding came from', async () => {
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'See page 1' }))
    expect(screen.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page')
  })

  it('approves and moves on to choosing goals', async () => {
    approveExtraction.mockResolvedValue({ data: { ...version, status: 'approved' } })
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Looks right, approve' }))
    const ask = screen.getByRole('alertdialog', { name: 'Approve these findings?' })
    await userEvent.click(within(ask).getByRole('button', { name: 'Cancel' }))
    expect(approveExtraction).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Looks right, approve' }))
    await userEvent.click(screen.getByRole('button', { name: 'Approve findings' }))
    await waitFor(() => expect(approveExtraction).toHaveBeenCalledWith(9))
    expect(await screen.findByText('Goals page')).toBeInTheDocument()
  })

  it('lets a Teacher look but leaves approval to the Coordinator', async () => {
    open(USERS.teacher)
    expect(await screen.findByText('The SNED Coordinator approves these findings.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Looks right, approve' })).not.toBeInTheDocument()
  })
})
