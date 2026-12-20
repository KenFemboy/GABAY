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
})
