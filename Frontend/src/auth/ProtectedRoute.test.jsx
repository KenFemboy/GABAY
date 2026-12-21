import { act, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import { NO_ACCESS_EVENT } from '../api/client'
import { NAV_ITEMS } from '../app/navigation'
import NoAccessWatcher from './NoAccessWatcher'
import { USERS } from '../test/renderWithAuth'
import { AuthContext } from './context'
import ProtectedRoute from './ProtectedRoute'
import { ROLES } from './roles'

function setup({ user, status, roles }) {
  const value = { user, status: status ?? (user ? 'authenticated' : 'anonymous'), login: vi.fn(), logout: vi.fn(), hasRole: () => false }
  render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={['/secret']}>
        <Routes>
          <Route element={<ProtectedRoute roles={roles} />}>
            <Route element={<p>Secret page</p>} path="/secret" />
          </Route>
          <Route element={<p>Login page</p>} path="/login" />
          <Route element={<ProtectedRoute />}>
            <Route element={<p>Choose your own password page</p>} path="/account/choose-password" />
          </Route>
          <Route element={<Home />} path="/dashboard" />
        </Routes>
        <NoAccessWatcher />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}
function Home() {
  const { state } = useLocation()
  return <p>{`Home page${state?.noAccess ? ', no access' : ''}`}</p>
}

describe('ProtectedRoute', () => {
  it('waits while the session is checked', () => {
    setup({ user: null, status: 'loading' })
    expect(screen.getByText('Checking your session…')).toBeInTheDocument()
  })

  it('sends anonymous visitors to the login page', () => {
    setup({ user: null })
    expect(screen.getByText('Login page')).toBeInTheDocument()
  })

  it('lets an account with a one-time password only choose its own password', () => {
    setup({ user: { ...USERS.teacher, must_change_password: true } })
    expect(screen.queryByText('Secret page')).not.toBeInTheDocument()
    expect(screen.getByText('Choose your own password page')).toBeInTheDocument()
  })

  it('sends roles that are not allowed home, which says why', () => {
    setup({ user: USERS.teacher, roles: [ROLES.SYSTEM_ADMIN] })
    expect(screen.queryByText('Secret page')).not.toBeInTheDocument()
    expect(screen.getByText('Home page, no access')).toBeInTheDocument()
  })

  it('goes home when the server refuses the page for this role', () => {
    setup({ user: USERS.admin, roles: [ROLES.SYSTEM_ADMIN] })
    expect(screen.getByText('Secret page')).toBeInTheDocument()
    act(() => { window.dispatchEvent(new CustomEvent(NO_ACCESS_EVENT)) })
    expect(screen.getByText('Home page, no access')).toBeInTheDocument()
  })

  it('shows the page to allowed roles', () => {
    setup({ user: USERS.admin, roles: [ROLES.SYSTEM_ADMIN] })
    expect(screen.getByText('Secret page')).toBeInTheDocument()
  })
})

describe('navigation by role', () => {
  const labelsFor = (role) => NAV_ITEMS.filter((i) => i.roles.includes(role)).map((i) => i.label)

  it('gives each role only the modules it can use', () => {
    expect(labelsFor(ROLES.SYSTEM_ADMIN)).toEqual(['Home', 'Audit log', 'School year', 'Users', 'System health'])
    expect(labelsFor(ROLES.SNED_COORDINATOR)).toEqual(
      ['Home', 'Learners', 'Goal bank', 'Progress alerts', 'Analytics', 'Audit log', 'School year'])
    expect(labelsFor(ROLES.TEACHER)).not.toContain('Audit log')
    expect(labelsFor(ROLES.TEACHER)).not.toContain('Users')
    expect(labelsFor(ROLES.SCHOOL_HEAD)).toContain('Analytics')
    expect(labelsFor(ROLES.SCHOOL_HEAD)).not.toContain('Users')
    expect(labelsFor(ROLES.TEACHER)).not.toContain('School year')
    expect(labelsFor(ROLES.SCHOOL_HEAD)).not.toContain('System health')
  })
})
