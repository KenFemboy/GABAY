import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createUser, listUsers, setOneTimePassword, updateUser } from '../../api/usersApi'
import { translate } from '../../shared/i18n/translate'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import { lastSignIn } from './lastSignIn'
import UsersPage from './UsersPage'

vi.mock('../../api/usersApi', () => ({ listUsers: vi.fn(), createUser: vi.fn(), updateUser: vi.fn(), setOneTimePassword: vi.fn() }))

const person = (id, name, overrides = {}) => ({
  id, name, email: `${name.split(' ')[0].toLowerCase()}@example.test`, role: 'teacher', status: 'active', last_login_at: new Date().toISOString(), ...overrides,
})
const PEOPLE = [
  person(1, 'Ada Admin', { role: 'system_admin' }),
  person(5, 'Lea Garcia', { last_login_at: null, must_change_password: true }),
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
    expect(within(await rowOf('Lea Garcia')).getByText('Must choose their own password')).toBeInTheDocument()
  })

  it('opens filtered from a home card', async () => {
    open('/admin/users?status=waiting')
    await rowOf('Lea Garcia')
    expect(listUsers).toHaveBeenCalledWith({ status: 'active', limit: 200 })
    expect(screen.getByText('1 user')).toBeInTheDocument()
    expect(screen.queryByText('Ada Admin')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Status')).toHaveValue('waiting')
  })

  it('adds a user with a one-time password made by GABAY, shown once', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    createUser.mockResolvedValue({ data: { id: 9, name: 'Lito Mendoza', one_time_password: 'Ab3dEf7hJk9m', must_change_password: true } })
    open()
    await rowOf('Lea Garcia')
    const add = screen.getByRole('button', { name: 'Add a user' })
    await user.click(add)
    let panel = screen.getByRole('region', { name: 'Add a user' })
    expect(within(panel).getByText(/GABAY makes a one-time password/)).toBeInTheDocument()
    expect(within(panel).queryByLabelText('Their password')).not.toBeInTheDocument()
    await user.type(within(panel).getByLabelText('Full name'), 'Lito Mendoza')
    await user.type(within(panel).getByLabelText('School email'), 'lito@example.test')
    await user.click(within(panel).getByRole('button', { name: 'Create account' }))
    await waitFor(() => expect(createUser).toHaveBeenCalledWith({ name: 'Lito Mendoza', email: 'lito@example.test', role: 'teacher' }))

    panel = screen.getByRole('region', { name: 'Password for Lito Mendoza' })
    expect(within(panel).getByRole('heading')).toHaveFocus()
    expect(within(panel).getByText('Ab3dEf7hJk9m')).toBeInTheDocument()
    expect(within(panel).getByText("Give this to them in person or by phone. It works only until they choose their own.")).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Copy' }))
    expect(writeText).toHaveBeenCalledWith('Ab3dEf7hJk9m')
    expect(within(panel).getByText('Copied.')).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Done' }))
    expect(screen.queryByText('Ab3dEf7hJk9m')).not.toBeInTheDocument() // never shown again
    expect(screen.getByText('Remember to give Lito Mendoza their password.')).toBeInTheDocument()
    expect(add).toHaveFocus()
  })

  it('sets a new one-time password after asking', async () => {
    const user = userEvent.setup()
    setOneTimePassword.mockResolvedValue({ data: { user: PEOPLE[1], one_time_password: 'Zx8cVb2nMq4w' } })
    open()
    await rowOf('Lea Garcia')
    await user.click(screen.getByRole('button', { name: 'Edit Lea Garcia' }))
    await user.click(within(screen.getByRole('region', { name: 'Edit Lea Garcia' })).getByRole('button', { name: 'Set a new password' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Set a new password for Lea Garcia?' })
    await user.click(within(dialog).getByRole('button', { name: 'Set a new password' }))
    expect(setOneTimePassword).toHaveBeenCalledWith(5)
    expect(await screen.findByText('Zx8cVb2nMq4w')).toBeInTheDocument()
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
    await userEvent.click(within(panel).getByRole('button', { name: 'Type a password instead' }))
    await userEvent.type(within(panel).getByLabelText('Their password'), 'a-long-password-1')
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
