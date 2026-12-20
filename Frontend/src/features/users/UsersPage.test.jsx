import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createUser, listUsers, updateUser } from '../../api/usersApi'
import { translate } from '../../shared/i18n/translate'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import { lastSignIn } from './lastSignIn'
import UsersPage from './UsersPage'

vi.mock('../../api/usersApi', () => ({ listUsers: vi.fn(), createUser: vi.fn(), updateUser: vi.fn() }))

const person = (id, name, overrides = {}) => ({
  id, name, email: `${name.split(' ')[0].toLowerCase()}@example.test`, role: 'teacher', status: 'active', last_login_at: new Date().toISOString(), ...overrides,
})
const PEOPLE = [
  person(1, 'Ada Admin', { role: 'system_admin' }),
  person(5, 'Lea Garcia', { last_login_at: null }),
  person(6, 'Tomas Ramos', { status: 'inactive', last_login_at: null }),
]
const open = (route = '/admin/users') => renderWithAuth(<UsersPage />, { user: USERS.admin, route, path: '/admin/users' })
const rowOf = async (name) => (await screen.findByText(name, { exact: false, selector: 'span' })).closest('tr')

describe('UsersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    listUsers.mockResolvedValue({ data: { items: PEOPLE, total: 3 } })
  })

  it('shows who is active, waiting for a first sign-in, or inactive', async () => {
    open()
    expect(within(await rowOf('Ada Admin')).getByText('Active')).toBeInTheDocument()
    expect(within(await rowOf('Lea Garcia')).getByText('Waiting')).toBeInTheDocument()
    expect(within(await rowOf('Tomas Ramos')).getByText('Inactive')).toBeInTheDocument()
    expect(within(await rowOf('Ada Admin')).getByText(/Last sign-in: Today/)).toBeInTheDocument()
    expect(screen.getByText('3 users')).toBeInTheDocument()
  })

  it('opens filtered from a home card', async () => {
    open('/admin/users?status=waiting')
    await rowOf('Lea Garcia')
    expect(listUsers).toHaveBeenCalledWith({ status: 'active', limit: 200 })
    expect(screen.getByText('1 user')).toBeInTheDocument()
    expect(screen.queryByText('Ada Admin')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Status')).toHaveValue('waiting')
  })

  it('adds a user beside the list, with every role explained', async () => {
    createUser.mockResolvedValue({ data: { id: 9, name: 'Lito Mendoza' } })
    open()
    await rowOf('Lea Garcia')
    const add = screen.getByRole('button', { name: 'Add a user' })
    await userEvent.click(add)
    const panel = screen.getByRole('region', { name: 'Add a user' })
    expect(within(panel).getByRole('heading', { name: 'Add a user' })).toHaveFocus()
    expect(within(panel).getByRole('radio', { name: /Teacher.*Logs the week/ })).toBeChecked()
    expect(within(panel).getByRole('radio', { name: /System Administrator.*Never opens learner records/ })).toBeInTheDocument()
    await userEvent.type(within(panel).getByLabelText('Full name'), 'Lito Mendoza')
    await userEvent.type(within(panel).getByLabelText('School email'), 'lito@example.test')
    await userEvent.click(within(panel).getByRole('radio', { name: /SNED Coordinator/ }))
    await userEvent.type(within(panel).getByLabelText('First password'), 'a-long-password-1')
    await userEvent.click(within(panel).getByRole('button', { name: 'Create account' }))
    await waitFor(() => expect(createUser).toHaveBeenCalledWith({
      name: 'Lito Mendoza', email: 'lito@example.test', role: 'sned_coordinator', password: 'a-long-password-1' }))
    expect(await screen.findByText(/Account created for Lito Mendoza/)).toBeInTheDocument()
    expect(add).toHaveFocus()
  })

  it('edits a user and sends only what changed', async () => {
    updateUser.mockResolvedValue({ data: PEOPLE[1] })
    open()
    await rowOf('Lea Garcia')
    await userEvent.click(screen.getByRole('button', { name: 'Edit Lea Garcia' }))
    const panel = screen.getByRole('region', { name: 'Edit Lea Garcia' })
    await userEvent.selectOptions(within(panel).getByLabelText('Status'), 'inactive')
    await userEvent.click(within(panel).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith(5, { status: 'inactive' }))
  })

  it('does not let Administrators change their own role or status', async () => {
    open()
    await rowOf('Ada Admin')
    await userEvent.click(screen.getByRole('button', { name: 'Edit Ada Admin' }))
    const panel = screen.getByRole('region', { name: 'Edit Ada Admin' })
    within(panel).getAllByRole('radio').forEach((radio) => expect(radio).toBeDisabled())
    expect(within(panel).getByText('You cannot change your own role.')).toBeInTheDocument()
    expect(within(panel).getByLabelText('Status')).toBeDisabled()
  })
})

describe('lastSignIn', () => {
  it('uses friendly words', () => {
    const t = (key, vars) => translate('en', key, vars)
    const now = new Date(2027, 0, 12, 9)
    const at = (...args) => lastSignIn(new Date(...args).toISOString(), t, 'en-US', now)
    expect(lastSignIn(null, t, 'en-US', now)).toBe('Never')
    expect(at(2027, 0, 12, 1)).toBe('Today')
    expect(at(2027, 0, 11, 23)).toBe('Yesterday')
    expect(at(2027, 0, 6, 23)).toBe('6 days ago')
    expect(at(2027, 0, 5, 9)).toBe('January 5')
    expect(at(2026, 11, 20, 9)).toBe('December 20, 2026')
  })
})
