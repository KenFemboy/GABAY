import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { exportAuditCsv, getAuditOptions, listAudit } from '../../api/auditApi'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import AuditPage from './AuditPage'

vi.mock('../../api/auditApi', () => ({ listAudit: vi.fn(), getAuditOptions: vi.fn(), exportAuditCsv: vi.fn() }))

const row = (id, overrides = {}) => ({
  id, occurred_at: '2026-11-20T03:00:00Z', actor_user_id: 2, actor_name: 'Cora Coordinator',
  actor_role: 'sned_coordinator', category: 'access', action: 'learner.view', entity_type: 'learner',
  entity_id: 5, learner_id: 5, learner_code: 'QA-0005', learner_name: 'Elias Estrada',
  summary: 'Opened learner profile', details: {}, ip_address: '127.0.0.1', user_agent: 'Firefox', request_id: 'req-1',
  ...overrides,
})

describe('AuditPage', () => {
  beforeEach(() => {
    getAuditOptions.mockResolvedValue({ data: {
      categories: ['access', 'change', 'approval', 'ai'], actions: ['learner.view', 'iep.finalize'],
      entity_types: ['learner', 'iep'], actors: [{ id: 2, name: 'Cora Coordinator' }] } })
    listAudit.mockResolvedValue({ data: { items: [row(1), row(2, { category: 'approval', action: 'iep.finalize',
      summary: 'Finalized IEP', entity_type: 'iep', entity_id: 9, details: { version_number: 1 } })], total: 2 } })
  })

  it('lists entries with links to the records', async () => {
    renderWithAuth(<AuditPage />, { user: USERS.coordinator, route: '/admin/audit', path: '/admin/audit' })
    expect(await screen.findByText('Opened learner profile')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'IEP #9' })).toHaveAttribute('href', '/learners/5/ieps/9')
    expect(screen.getByText(/Learner and record events/)).toBeInTheDocument()  // Coordinator wording
    expect(listAudit).toHaveBeenCalledWith({ offset: 0, limit: 50 })
  })

  it('applies filters and filters by learner from a row', async () => {
    renderWithAuth(<AuditPage />, { user: USERS.admin, route: '/admin/audit', path: '/admin/audit' })
    await screen.findByText('Finalized IEP')
    await userEvent.selectOptions(screen.getByLabelText('Type'), 'approval')
    await userEvent.type(screen.getByLabelText('Search'), 'finalized')
    await userEvent.click(screen.getByRole('button', { name: 'Apply filters' }))
    await waitFor(() => expect(listAudit).toHaveBeenLastCalledWith({ category: 'approval', q: 'finalized', offset: 0, limit: 50 }))

    await userEvent.click(screen.getAllByTitle('Show only this learner')[0])
    await waitFor(() => expect(listAudit).toHaveBeenLastCalledWith(expect.objectContaining({ learner_id: '5' })))
  })

  it('shows details on demand', async () => {
    renderWithAuth(<AuditPage />, { user: USERS.admin, route: '/admin/audit', path: '/admin/audit' })
    await screen.findByText('Finalized IEP')
    const buttons = screen.getAllByRole('button', { name: 'Details' })
    await userEvent.click(buttons[1])
    expect(screen.getByText('version number:')).toBeInTheDocument()
    expect(screen.getByText('Firefox')).toBeInTheDocument()
  })

  it('pages through results', async () => {
    listAudit.mockResolvedValue({ data: { items: [row(1)], total: 120 } })
    renderWithAuth(<AuditPage />, { user: USERS.admin, route: '/admin/audit', path: '/admin/audit' })
    expect(await screen.findByText('1–50 of 120')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Newer' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Older' }))
    await waitFor(() => expect(listAudit).toHaveBeenLastCalledWith({ offset: 50, limit: 50 }))
  })

  it('exports the filtered log as CSV', async () => {
    exportAuditCsv.mockResolvedValue({ data: new Blob(['id\n1\n'], { type: 'text/csv' }) })
    URL.createObjectURL = vi.fn(() => 'blob:csv')
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    renderWithAuth(<AuditPage />, { user: USERS.admin, route: '/admin/audit?learner_id=5', path: '/admin/audit' })
    await screen.findByText('Finalized IEP')
    await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    await waitFor(() => expect(exportAuditCsv).toHaveBeenCalledWith({ learner_id: '5' }))
    expect(click).toHaveBeenCalled()
  })

  it('shows an empty result', async () => {
    listAudit.mockResolvedValue({ data: { items: [], total: 0 } })
    renderWithAuth(<AuditPage />, { user: USERS.admin, route: '/admin/audit', path: '/admin/audit' })
    const table = await screen.findByRole('table')
    expect(await within(table).findByText('No audit entries match these filters.')).toBeInTheDocument()
  })
})
