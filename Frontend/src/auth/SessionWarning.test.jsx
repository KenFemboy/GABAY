import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import * as authApi from '../api/authApi'
import { getToken, SESSION_EXPIRED_EVENT, setToken } from '../api/client'
import { USERS } from '../test/renderWithAuth'
import { AuthProvider } from './AuthContext'
import { rememberClock, savesByItself, secondsLeft } from './session'
import useAuth from './useAuth'

vi.mock('../api/authApi', () => ({ getMe: vi.fn(), refresh: vi.fn(), login: vi.fn(), logout: vi.fn() }))

const NOW = new Date('2026-12-20T08:00:00Z')
const token = (minutes, issued = NOW) => {
  const iat = issued.getTime() / 1000
  return `h.${btoa(JSON.stringify({ sub: '3', iat, exp: iat + minutes * 60 }))}.s`
}
const Probe = () => { const { user, expired } = useAuth(); return <p>{user ? `hello ${user.name}` : `signed out, expired: ${expired}`}</p> }
const open = async (path) => {
  render(<MemoryRouter initialEntries={[path]}><AuthProvider><Probe /></AuthProvider></MemoryRouter>)
  await act(() => vi.advanceTimersByTimeAsync(0))
}
const pass = (minutes) => act(() => vi.advanceTimersByTimeAsync(minutes * 60_000))

describe('session warning', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW })
    sessionStorage.clear()
    authApi.getMe.mockReset().mockResolvedValue({ data: USERS.teacher })
    authApi.refresh.mockReset()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('appears two minutes before the end and "Stay signed in" renews the session', async () => {
    setToken(token(60))
    await open('/learners/4/log')
    await pass(57.5)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    await pass(0.6)
    expect(screen.getByRole('status')).toHaveTextContent("You'll be signed out in 2 minutes. Anything you typed is saved.")
    await pass(1)
    expect(screen.getByRole('status')).toHaveTextContent("You'll be signed out in 1 minute.")

    const renewed = token(60, new Date(NOW.getTime() + 59 * 60_000))
    authApi.refresh.mockResolvedValue({ data: { access_token: renewed } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Stay signed in' })) })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(getToken()).toBe(renewed)
  })

  it('does not promise that work is saved on screens that do not save by themselves', async () => {
    setToken(token(1))
    await open('/learners/new')
    expect(screen.getByRole('status')).toHaveTextContent('Save your work, or stay signed in.')
    expect([savesByItself('/learners/3/ieps/9'), savesByItself('/learners/3/evaluations/2'), savesByItself('/learners/3')]).toEqual([true, true, false])
  })

  it('says so when the session could not be renewed', async () => {
    setToken(token(1))
    authApi.refresh.mockRejectedValue({ request: {} })
    await open('/dashboard')
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Stay signed in' })) })
    expect(screen.getByRole('status')).toHaveTextContent("We couldn't reach the server.")
  })

  it('lets the server end the session, and waits while offline', async () => {
    setToken(token(1))
    await open('/learners/4/log')
    authApi.getMe.mockClear()
    authApi.getMe.mockImplementation(() => {
      window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT, { detail: { code: 'token_expired', message: 'Your session has expired.' } }))
      return Promise.reject(new Error('401'))
    })
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    await pass(2)
    expect(authApi.getMe).not.toHaveBeenCalled()
    expect(screen.getByText('hello Tess Teacher')).toBeInTheDocument()
    online.mockReturnValue(true)
    await pass(0.1)
    expect(screen.getByText('signed out, expired: true')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Stay signed in' })).not.toBeInTheDocument()
  })

  it('corrects for a device whose clock is wrong', () => {
    const issued = token(60, new Date(NOW.getTime() - 3 * 3600_000)) // this device is 3 hours ahead
    rememberClock(issued)
    expect(secondsLeft(issued)).toBe(3600)
    expect(secondsLeft('not a token')).toBeNull()
  })
})
