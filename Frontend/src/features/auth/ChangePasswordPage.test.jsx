import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { changePassword } from '../../api/authApi'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import ChangePasswordPage from './ChangePasswordPage'

vi.mock('../../api/authApi', () => ({ changePassword: vi.fn() }))

const rules = () => within(screen.getByRole('list', { name: 'Password rules' })).getAllByRole('listitem').map((li) => li.textContent)
const submit = (user) => user.click(screen.getByRole('button', { name: 'Change password' }))

describe('ChangePasswordPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('ticks the rules while typing and says when the passwords differ', async () => {
    const user = userEvent.setup()
    const { auth } = renderWithAuth(<ChangePasswordPage />, { user: USERS.teacher, route: '/p', path: '/p', extraRoutes: <Route element={<p>Login page</p>} path="/login" /> })
    expect(rules()).toEqual(['At least 10 characters: not yet', 'Has a number: not yet', 'Not the same as your current password: not yet'])
    await user.type(screen.getByLabelText('Current password'), 'old-password-1')
    await user.type(screen.getByLabelText('New password'), 'sampaguita')
    expect(rules()).toEqual(['At least 10 characters: done', 'Has a number: not yet', 'Not the same as your current password: done'])
    await submit(user)
    expect(screen.getByText('Follow the rules below.')).toBeInTheDocument()
    expect(screen.getByLabelText('New password')).toHaveFocus()

    await user.type(screen.getByLabelText('New password'), '2027')
    const again = screen.getByLabelText('Type the new password again')
    await user.type(again, 'sampaguita202')
    expect(again).toHaveAccessibleDescription("The two new passwords don't match yet.")
    await submit(user)
    expect(changePassword).not.toHaveBeenCalled()
    await user.type(again, '7')
    expect(screen.queryByText("The two new passwords don't match yet.")).not.toBeInTheDocument()

    changePassword.mockResolvedValue({})
    await submit(user)
    await waitFor(() => expect(changePassword).toHaveBeenCalledWith('old-password-1', 'sampaguita2027'))
    expect(auth.logout).toHaveBeenCalledWith(expect.objectContaining({ callServer: false }))
  })

  it('asks a first-time user to choose their own password, and lets them sign out instead', async () => {
    const user = userEvent.setup()
    const { auth } = renderWithAuth(<ChangePasswordPage firstSignIn />, { user: { ...USERS.teacher, must_change_password: true }, route: '/p', path: '/p' })
    expect(screen.getByRole('heading', { name: 'Choose your own password' })).toBeInTheDocument()
    expect(screen.getByText(/one-time password from the Administrator/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Cancel' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(auth.logout).toHaveBeenCalledWith()
    await user.type(screen.getByLabelText('The password you were given'), 'Ab3dEf7hJk9m')
    await user.type(screen.getByLabelText('Your own password'), 'my-own-password-5')
    await user.type(screen.getByLabelText('Type the new password again'), 'my-own-password-5')
    changePassword.mockResolvedValue({})
    await user.click(screen.getByRole('button', { name: 'Save my password' }))
    await waitFor(() => expect(changePassword).toHaveBeenCalledWith('Ab3dEf7hJk9m', 'my-own-password-5'))
    expect(auth.logout).toHaveBeenLastCalledWith(expect.objectContaining({ notice: 'Password saved. Sign in with your own password.' }))
  })

  it('is not shown once the password is their own', () => {
    renderWithAuth(<ChangePasswordPage firstSignIn />, { user: USERS.teacher, route: '/p', path: '/p', extraRoutes: <Route element={<p>Home page</p>} path="/dashboard" /> })
    expect(screen.getByText('Home page')).toBeInTheDocument()
  })
})
