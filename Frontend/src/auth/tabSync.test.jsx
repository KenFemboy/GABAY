import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as authApi from '../api/authApi'
import client, { getToken, NO_ACCESS_EVENT, PASSWORD_CHANGE_EVENT, SESSION_EXPIRED_EVENT, setToken } from '../api/client'
import { USERS } from '../test/renderWithAuth'
import { AuthProvider } from './AuthContext'
import { getClockOffset } from './session'
import useAuth from './useAuth'

vi.mock('../api/authApi', () => ({ getMe: vi.fn(), refresh: vi.fn(), login: vi.fn(), logout: vi.fn() }))

/** Another open tab of the same browser. */
function otherTab() {
  const channel = new BroadcastChannel('gabay.session')
  const heard = []
  channel.onmessage = ({ data }) => heard.push(data)
  return { channel, heard, post: (message) => channel.postMessage(message) }
}

function Probe() {
  const { user, status, logout, passwordChanged } = useAuth()
  const { pathname } = useLocation()
  const [kept, setKept] = useState(null)
  return (
    <>
      <p>{status === 'loading' ? 'checking' : user ? `hello ${user.name}` : 'signed out'}</p>
      <p>{`at ${pathname}`}</p>
      <button onClick={() => logout()} type="button">Sign out</button>
      <button onClick={() => setKept(passwordChanged({ access_token: 'after-change', user: USERS.teacher }))} type="button">New password</button>
      <button onClick={() => setKept(passwordChanged(''))} type="button">Old server</button>
      {kept !== null && <p>{`kept ${kept}`}</p>}
    </>
  )
}
const open = (path = '/learners/4') => render(
  <MemoryRouter initialEntries={[path]}>
    <AuthProvider>
      <Routes><Route element={<Probe />} path="*" /></Routes>
    </AuthProvider>
  </MemoryRouter>,
)

describe('open tabs share the session', () => {
  beforeEach(() => {
    authApi.getMe.mockReset().mockResolvedValue({ data: USERS.teacher })
    authApi.logout.mockReset().mockResolvedValue({})
  })

  it('a new tab takes the session of a tab that is signed in', async () => {
    const tab = otherTab()
    tab.channel.onmessage = ({ data }) => {
      if (data.type === 'ask') tab.post({ type: 'token', to: data.id, token: 'shared-token', clock: 7 })
    }
    open()
    expect(screen.getByText('checking')).toBeInTheDocument()
    expect(await screen.findByText('hello Tess Teacher')).toBeInTheDocument()
    expect(getToken()).toBe('shared-token')
    expect(getClockOffset()).toBe(7)
  })

  it('asks to sign in when no other tab is open', async () => {
    open()
    expect(await screen.findByText('signed out')).toBeInTheDocument()
    expect(authApi.getMe).not.toHaveBeenCalled()
  })

  it('answers a new tab, and signs every tab out together', async () => {
    setToken('mine')
    const tab = otherTab()
    open()
    expect(await screen.findByText('hello Tess Teacher')).toBeInTheDocument()
    tab.post({ type: 'ask', id: 'new-tab' })
    await waitFor(() => expect(tab.heard).toContainEqual(expect.objectContaining({ type: 'token', to: 'new-tab', token: 'mine' })))

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(screen.getByText('signed out')).toBeInTheDocument()
    await waitFor(() => expect(tab.heard).toContainEqual(expect.objectContaining({ type: 'signout' })))
  })

  it('follows a sign-in, a renewal and a sign-out in another tab', async () => {
    const tab = otherTab()
    open()
    expect(await screen.findByText('signed out')).toBeInTheDocument()
    tab.post({ type: 'session', token: 't1', clock: 0, user: USERS.teacher })
    expect(await screen.findByText('hello Tess Teacher')).toBeInTheDocument()
    expect(getToken()).toBe('t1')
    tab.post({ type: 'session', token: 't2', clock: 0, user: USERS.teacher })
    await waitFor(() => expect(getToken()).toBe('t2'))
    expect(screen.getByText('at /learners/4')).toBeInTheDocument() // same person: the page stays
    tab.post({ type: 'signout', notice: null, expired: true })
    expect(await screen.findByText('signed out')).toBeInTheDocument()
    expect(getToken()).toBeNull()
  })

  it('leaves the page when another account signs in', async () => {
    setToken('mine')
    const tab = otherTab()
    open('/learners/4')
    expect(await screen.findByText('hello Tess Teacher')).toBeInTheDocument()
    tab.post({ type: 'session', token: 'theirs', clock: 0, user: USERS.coordinator })
    expect(await screen.findByText('hello Cora Coordinator')).toBeInTheDocument()
    expect(screen.getByText('at /dashboard')).toBeInTheDocument()
  })

  it('keeps this tab and the others signed in after a password change', async () => {
    setToken('before-change')
    const tab = otherTab()
    open()
    expect(await screen.findByText('hello Tess Teacher')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Old server' }))
    expect(screen.getByText('kept false')).toBeInTheDocument()
    expect(getToken()).toBe('before-change')

    await userEvent.click(screen.getByRole('button', { name: 'New password' }))
    expect(screen.getByText('kept true')).toBeInTheDocument()
    expect(getToken()).toBe('after-change')
    expect(screen.getByText('hello Tess Teacher')).toBeInTheDocument()
    await waitFor(() => expect(tab.heard).toContainEqual(expect.objectContaining({ type: 'session', token: 'after-change' })))
  })

  it('tells the other tabs when the server ends the session', async () => {
    setToken('mine')
    const tab = otherTab()
    open()
    expect(await screen.findByText('hello Tess Teacher')).toBeInTheDocument()
    act(() => { window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT, { detail: { code: 'token_expired', message: 'Ended.' } })) })
    await waitFor(() => expect(tab.heard).toContainEqual({ type: 'signout', notice: 'Ended.', expired: true }))
  })
})

describe('answers the API client acts on', () => {
  const rejected = client.interceptors.response.handlers.at(-1).rejected
  const refuse = (status, { token = 'current', method = 'get', code } = {}) => rejected({
    config: { method, headers: { Authorization: `Bearer ${token}` } },
    response: { status, data: { error: { code, message: 'No.' } } },
  }).catch(() => {})

  it('ends the session only for the token in use', async () => {
    setToken('current')
    const ended = vi.fn()
    window.addEventListener(SESSION_EXPIRED_EVENT, ended)
    await refuse(401, { token: 'older' }) // renewed meanwhile in another tab
    expect(getToken()).toBe('current')
    await refuse(401)
    expect(getToken()).toBeNull()
    expect(ended).toHaveBeenCalledTimes(1)
    window.removeEventListener(SESSION_EXPIRED_EVENT, ended)
  })

  it('reports a page refused for this role, not a refused button', async () => {
    setToken('current')
    const noAccess = vi.fn()
    window.addEventListener(NO_ACCESS_EVENT, noAccess)
    await refuse(403, { method: 'post', code: 'forbidden' })
    await refuse(403, { code: 'password_change_required' })
    expect(noAccess).not.toHaveBeenCalled()
    await refuse(403, { code: 'forbidden' })
    expect(noAccess).toHaveBeenCalledTimes(1)
    window.removeEventListener(NO_ACCESS_EVENT, noAccess)
  })

  it('reports an account that must choose its own password first', async () => {
    setToken('current')
    const mustChange = vi.fn()
    window.addEventListener(PASSWORD_CHANGE_EVENT, mustChange)
    await refuse(403, { code: 'forbidden' })
    expect(mustChange).not.toHaveBeenCalled()
    await refuse(403, { method: 'post', code: 'password_change_required' })
    expect(mustChange).toHaveBeenCalledTimes(1)
    window.removeEventListener(PASSWORD_CHANGE_EVENT, mustChange)
  })
})
