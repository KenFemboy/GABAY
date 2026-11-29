import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { getRecordHistory } from '../../api/auditApi'
import HistoryPanel from './HistoryPanel'

vi.mock('../../api/auditApi', () => ({ getRecordHistory: vi.fn() }))

const item = (id, overrides = {}) => ({
  id, occurred_at: '2026-11-20T03:00:00Z', actor_name: 'Cora Coordinator', actor_role: 'sned_coordinator',
  category: 'approval', action: 'iep.finalize', entity_type: 'iep', entity_id: 9, summary: 'Finalized IEP',
  details: { version_number: 1, status: { from: 'draft', to: 'finalized' } }, ...overrides,
})

describe('HistoryPanel', () => {
  beforeEach(() => {
    getRecordHistory.mockReset()
  })

  it('loads only when opened', async () => {
    getRecordHistory.mockResolvedValue({ data: { items: [item(1)], total: 1 } })
    render(<HistoryPanel entityId={9} entityType="iep" title="IEP history" />)
    expect(getRecordHistory).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: /IEP history/ }))
    expect(await screen.findByText('Finalized IEP')).toBeInTheDocument()
    expect(getRecordHistory).toHaveBeenCalledWith('iep', 9, { limit: 25 })
    expect(screen.getByText('Approval')).toBeInTheDocument()
    expect(screen.getByText(/Cora Coordinator \(SNED Coordinator\)/)).toBeInTheDocument()
    expect(screen.getByText('draft → finalized')).toBeInTheDocument()
  })

  it('shows an empty state', async () => {
    getRecordHistory.mockResolvedValue({ data: { items: [], total: 0 } })
    render(<HistoryPanel defaultOpen entityId={1} entityType="learner" />)
    expect(await screen.findByText('No recorded activity yet.')).toBeInTheDocument()
  })

  it('pages through older entries and can refresh', async () => {
    getRecordHistory.mockResolvedValueOnce({ data: { items: [item(2)], total: 30 } })
    getRecordHistory.mockResolvedValueOnce({ data: { items: [item(2), item(1, { summary: 'Started IEP draft' })], total: 30 } })
    getRecordHistory.mockResolvedValue({ data: { items: [item(2)], total: 30 } })
    render(<HistoryPanel defaultOpen entityId={9} entityType="iep" />)
    await userEvent.click(await screen.findByRole('button', { name: /Show older \(29 more\)/ }))
    expect(await screen.findByText('Started IEP draft')).toBeInTheDocument()
    expect(getRecordHistory).toHaveBeenLastCalledWith('iep', 9, { limit: 50 })
    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(getRecordHistory).toHaveBeenCalledTimes(3)
  })

  it('labels other record types on the learner-wide history', async () => {
    getRecordHistory.mockResolvedValue({ data: { items: [item(1)], total: 1 } })
    render(<HistoryPanel defaultOpen entityId={5} entityType="learner" showEntity />)
    expect(await screen.findByText('· IEP #9')).toBeInTheDocument()
  })

  it('shows errors from the server', async () => {
    getRecordHistory.mockRejectedValue({ response: { data: { error: { message: 'Learner not found.' } } } })
    render(<HistoryPanel defaultOpen entityId={5} entityType="learner" />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Learner not found.')
  })
})
