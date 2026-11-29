import { render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'

import { AuthContext } from '../auth/context'

/**
 * Render inside a router and a fake auth context.
 * options.user  – signed-in user ({ id, name, role }) or null
 * options.route – starting URL; options.path – route pattern (for useParams)
 */
export function renderWithAuth(ui, { user = null, status, route = '/', path = '*', extraRoutes = null, auth = {} } = {}) {
  const value = {
    user,
    status: status ?? (user ? 'authenticated' : 'anonymous'),
    notice: null,
    login: vi.fn(),
    logout: vi.fn(),
    hasRole: (...roles) => Boolean(user && roles.includes(user.role)),
    ...auth,
  }
  const result = render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route element={ui} path={path} />
          {extraRoutes}
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  return { ...result, auth: value }
}

export const USERS = {
  admin: { id: 1, name: 'Ada Admin', role: 'system_admin' },
  coordinator: { id: 2, name: 'Cora Coordinator', role: 'sned_coordinator' },
  teacher: { id: 3, name: 'Tess Teacher', role: 'teacher' },
  head: { id: 4, name: 'Hal Head', role: 'school_head' },
}
