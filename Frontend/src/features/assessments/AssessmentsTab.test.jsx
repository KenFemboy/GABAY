import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { listAssessments } from '../../api/assessmentApi'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import AssessmentsTab from './AssessmentsTab'

vi.mock('../../api/assessmentApi', () => ({ deleteDocument: vi.fn(), getDocumentUrl: vi.fn(), listAssessments: vi.fn(), processAssessment: vi.fn() }))

const report = (status) => ({
  id: 1, assessment_date: '2026-12-11', assessment_type: 'formal', assessor: 'Licensed Psychologist (sample)',
  document: { original_filename: 'formal_report.pdf' }, processing_status: status,
})
const show = (props) => renderWithAuth(<AssessmentsTab learner={{ id: 5 }} {...props} />, { user: USERS.coordinator })

describe('AssessmentsTab right after a report is saved', () => {
  beforeEach(() => vi.clearAllMocks())

  it('says the report is ready even when GABAY read it before the list loaded', async () => {
    listAssessments.mockResolvedValue({ data: { items: [report('needs_review')], total: 1 } })
    const onChanged = vi.fn()
    show({ onChanged, reading: true })
    expect(await screen.findByText('A report is ready to check.')).toBeInTheDocument()
    expect(onChanged).toHaveBeenCalledTimes(1) // the step tracker loads again
  })

  it('waits for the reading to finish when it is still going', async () => {
    listAssessments.mockResolvedValue({ data: { items: [report('processing')], total: 1 } })
    const onChanged = vi.fn()
    show({ onChanged, reading: true })
    await waitFor(() => expect(listAssessments).toHaveBeenCalledTimes(1))
    await screen.findByText('formal_report.pdf')
    expect(screen.queryByText('A report is ready to check.')).not.toBeInTheDocument()
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('says nothing when the list is just opened', async () => {
    listAssessments.mockResolvedValue({ data: { items: [report('needs_review')], total: 1 } })
    const onChanged = vi.fn()
    show({ onChanged })
    await screen.findByText('formal_report.pdf')
    expect(screen.queryByText('A report is ready to check.')).not.toBeInTheDocument()
    expect(onChanged).not.toHaveBeenCalled()
  })
})
