import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { exportAuditCsv, getAuditOptions, listAudit } from '../../api/auditApi'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import AuditPage from './AuditPage'

vi.mock('../../api/auditApi', () => ({ listAudit: vi.fn(), getAuditOptions: vi.fn(), exportAuditCsv: vi.fn() }))

const row = (id, overrides = {}) => ({
  id, occurred_at: new Date().toISOString(), actor_user_id: 2, actor_name: 'Cora Coordinator',
  actor_role: 'sned_coordinator', category: 'access', action: 'learner.view', entity_type: 'learner',
  entity_id: 5, learner_id: 5, learner_code: 'QA-0005', learner_name: 'Elias Estrada',
  summary: 'Opened learner profile', details: {}, ip_address: '127.0.0.1', user_agent: 'Firefox', request_id: 'req-1',
  ...overrides,
})
const finalized = row(2, { category: 'approval', action: 'iep.finalize', summary: 'Finalized IEP', entity_type: 'iep', entity_id: 9, details: { version_number: 1 } })
const open = (user, route = '/admin/audit') => renderWithAuth(<AuditPage />, { user, route, path: '/admin/audit' })
/** The list item whose sentence reads `text` (names are in their own elements). */
const entry = async (text) => (await screen.findAllByRole('listitem')).find((li) => li.querySelector('p').textContent === text)

describe('AuditPage', () => {
  beforeEach(() => {
    getAuditOptions.mockResolvedValue({ data: {
      categories: ['access', 'change', 'approval', 'ai'], actions: ['learner.view', 'iep.finalize'],
      entity_types: ['learner', 'iep'], actors: [{ id: 2, name: 'Cora Coordinator' }] } })
    listAudit.mockReset()
    listAudit.mockResolvedValue({ data: { items: [row(1), finalized], total: 2 } })
  })

  it('tells the story of each day in plain sentences', async () => {
    open(USERS.coordinator)
    expect(await screen.findByRole('heading', { name: /^Today · \w+, \w+ \d+$/ })).toBeInTheDocument()
    const viewed = await entry('Cora Coordinator opened the profile of Elias Estrada')
    expect(within(viewed).getByText('Viewed')).toBeInTheDocument()
    const done = await entry('Cora Coordinator finalized the IEP of Elias Estrada')
    expect(within(done).getByRole('link', { name: 'IEP #9' })).toHaveAttribute('href', '/learners/5/ieps/9')
    expect(screen.getByText(/Entries can't be edited or deleted/)).toBeInTheDocument()
    expect(screen.getByText(/Every time a learner record is opened/)).toBeInTheDocument() // Coordinator wording
    expect(screen.getByText('Showing 2 of 2 entries')).toBeInTheDocument()
    expect(listAudit).toHaveBeenCalledWith({ offset: 0, limit: 50 })
  })

  it('shows before and after, the matching version without a score, and unusual sign-ins', async () => {
    const failed = (id) => row(id, { category: 'auth', action: 'auth.login_failed', actor_user_id: null, actor_name: 'anonymous', actor_role: null,
      entity_type: null, entity_id: null, learner_id: null, details: { email: 'tomas@example.test' } })
    listAudit.mockResolvedValue({ data: { items: [
      row(20, { category: 'admin', action: 'user.update', entity_type: 'user', entity_id: 2, learner_id: null, details: { status: { from: 'active', to: 'inactive' } } }),
      row(21, { category: 'ai', action: 'recommendation.accept', entity_type: 'recommendation', details: { score: 0.81, model_version: 'minilm-l6' } }),
      ...[30, 31, 32, 33, 34].map(failed),
    ], total: 7 } })
    open(USERS.admin)
    const account = await entry('Cora Coordinator changed the account of Cora Coordinator')
    expect(within(account).getByText('Before').parentElement).toHaveTextContent('Status: Active')
    expect(within(account).getByText('After').parentElement).toHaveTextContent('Status: Inactive')
    const suggestion = await entry('Cora Coordinator accepted a suggested goal for Elias Estrada')
    expect(within(suggestion).getByText('Suggestion')).toBeInTheDocument()
    expect(within(suggestion).getByText('Matching version: minilm-l6')).toBeInTheDocument()
    await userEvent.click(within(suggestion).getByRole('button', { name: 'Details' }))
    expect(suggestion).not.toHaveTextContent('0.81')
    // The Administrator cannot open learner records, so there is no link to one.
    expect(within(suggestion).queryByRole('link')).not.toBeInTheDocument()
    expect(screen.getAllByText('Unusual')).toHaveLength(5)
  })

  it('applies filters and filters by learner from an entry', async () => {
    open(USERS.admin)
    await entry('Cora Coordinator finalized the IEP of Elias Estrada')
    await userEvent.selectOptions(screen.getByLabelText('What'), 'Approvals')
    await userEvent.type(screen.getByLabelText('Search'), 'finalized')
    await userEvent.click(screen.getByRole('button', { name: 'Show results' }))
    await waitFor(() => expect(listAudit).toHaveBeenLastCalledWith({ category: 'approval', q: 'finalized', offset: 0, limit: 50 }))

    expect(screen.queryByLabelText('Learner ID')).not.toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: 'Show only this learner' })[0])
    await waitFor(() => expect(listAudit).toHaveBeenLastCalledWith(expect.objectContaining({ learner_id: '5' })))
    expect(screen.getByLabelText('Learner ID')).toHaveValue('5')
  })

  it('shows details on demand', async () => {
    open(USERS.admin)
    const done = await entry('Cora Coordinator finalized the IEP of Elias Estrada')
    await userEvent.click(within(done).getByRole('button', { name: 'Details' }))
    expect(within(done).getByText('version number:')).toBeInTheDocument()
    expect(within(done).getByText('Firefox')).toBeInTheDocument()
    expect(within(done).getByRole('button', { name: 'Hide details' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('adds 50 more entries below, without repeating any', async () => {
    const page = (from, count) => Array.from({ length: count }, (_, i) => row(from - i))
    listAudit.mockResolvedValueOnce({ data: { items: page(200, 50), total: 120 } })
    listAudit.mockResolvedValueOnce({ data: { items: page(151, 50), total: 121 } }) // one new entry arrived meanwhile
    open(USERS.admin)
    expect(await screen.findByText('Showing 50 of 120 entries')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Show 50 more' }))
    expect(await screen.findByText('Showing 99 of 121 entries')).toBeInTheDocument()
    expect(listAudit).toHaveBeenLastCalledWith({ offset: 50, limit: 50 })
    expect(screen.getByRole('button', { name: 'Show 22 more' })).toBeInTheDocument()
  })

  it('downloads the filtered log as CSV', async () => {
    exportAuditCsv.mockResolvedValue({ data: new Blob(['id\n1\n'], { type: 'text/csv' }) })
    URL.createObjectURL = vi.fn(() => 'blob:csv')
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    open(USERS.admin, '/admin/audit?learner_id=5')
    await entry('Cora Coordinator finalized the IEP of Elias Estrada')
    await userEvent.click(screen.getByRole('button', { name: 'Download CSV' }))
    await waitFor(() => expect(exportAuditCsv).toHaveBeenCalledWith({ learner_id: '5' }))
    expect(click).toHaveBeenCalled()
  })

  it('shows an empty result', async () => {
    listAudit.mockResolvedValue({ data: { items: [], total: 0 } })
    open(USERS.admin)
    expect(await screen.findByText('No audit entries match these filters.')).toBeInTheDocument()
  })
})
