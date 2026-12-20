import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import LoginPage from './LoginPage'

const dashboard = <Route element={<p>Dashboard page</p>} path="/dashboard" />

describe('LoginPage', () => {
  it('keeps the button disabled until both fields are filled', async () => {
    renderWithAuth(<LoginPage />, { route: '/login', path: '/login' })
    const button = screen.getByRole('button', { name: 'Sign in' })
    expect(button).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Email'), 'coordinator@example.test')
    expect(button).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Password'), 'secret-password')
    expect(button).toBeEnabled()
  })

  it('signs in and goes to the dashboard', async () => {
    const login = vi.fn().mockResolvedValue(USERS.coordinator)
    renderWithAuth(<LoginPage />, { route: '/login', path: '/login', auth: { login }, extraRoutes: dashboard })
    await userEvent.type(screen.getByLabelText('Email'), 'coordinator@example.test')
    await userEvent.type(screen.getByLabelText('Password'), 'secret-password')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(login).toHaveBeenCalledWith('coordinator@example.test', 'secret-password')
    expect(await screen.findByText('Dashboard page')).toBeInTheDocument()
  })

  it('shows the server message when sign-in fails', async () => {
    const login = vi.fn().mockRejectedValue({
      response: { data: { error: { code: 'too_many_attempts', message: 'Too many failed sign-in attempts. Try again in 15 minutes.' } } },
    })
    renderWithAuth(<LoginPage />, { route: '/login', path: '/login', auth: { login } })
    await userEvent.type(screen.getByLabelText('Email'), 'x@example.test')
    await userEvent.type(screen.getByLabelText('Password'), 'wrong')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many failed sign-in attempts')
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled()
  })

  it('shows the session-expired notice', () => {
    renderWithAuth(<LoginPage />, { route: '/login', path: '/login', auth: { notice: 'Your session has expired.' } })
    expect(screen.getByRole('status')).toHaveTextContent('Your session has expired.')
  })

  it('promises a saved draft only on screens that save by themselves', () => {
    const at = (pathname) => renderWithAuth(<LoginPage />, { route: { pathname: '/login', state: { from: { pathname, search: '' } } }, path: '/login', auth: { expired: true, notice: 'Your session has expired.' } })
    const first = at('/learners/4/log')
    expect(screen.getByRole('status')).toHaveTextContent('Your draft was saved. Sign in to pick up where you left off.')
    first.unmount()
    at('/learners/new')
    expect(screen.getByRole('status')).toHaveTextContent('your session ended. Sign in to continue.')
  })

  it('can show the password', async () => {
    renderWithAuth(<LoginPage />, { route: '/login', path: '/login' })
    await userEvent.type(screen.getByLabelText('Password'), 'secret')
    await userEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text')
    await userEvent.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password')
  })

  it('redirects a signed-in user away from the login page', () => {
    renderWithAuth(<LoginPage />, { user: USERS.teacher, route: '/login', path: '/login', extraRoutes: dashboard })
    expect(screen.getByText('Dashboard page')).toBeInTheDocument()
  })
})
