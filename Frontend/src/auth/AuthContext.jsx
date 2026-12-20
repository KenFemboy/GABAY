import { useCallback, useEffect, useMemo, useState } from 'react'

import * as authApi from '../api/authApi'
import { SESSION_EXPIRED_EVENT, clearToken, getToken, setToken } from '../api/client'
import { AuthContext } from './context'
import { rememberClock } from './session'
import SessionWarning from './SessionWarning'

/**
 * status: 'loading'       – checking a stored token with GET /auth/me
 *         'authenticated' – user is set
 *         'anonymous'     – no valid session
 * notice: message shown on the login page (e.g. password changed)
 * expired: the session reached its end; the login page words this itself
 */
export function AuthProvider({ children }) {
  const [state, setState] = useState(() => ({
    user: null,
    status: getToken() ? 'loading' : 'anonymous',
    notice: null,
    expired: false,
  }))

  useEffect(() => {
    if (!getToken()) return undefined
    let active = true
    authApi
      .getMe()
      .then(({ data }) => {
        if (active) setState({ user: data, status: 'authenticated', notice: null, expired: false })
      })
      .catch(() => {
        if (!active) return
        clearToken()
        setState((prev) => ({ ...prev, user: null, status: 'anonymous' }))
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const onExpired = (event) => {
      setState({ user: null, status: 'anonymous', notice: event.detail?.message ?? null, expired: event.detail?.code === 'token_expired' })
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  }, [])

  const login = useCallback(async (email, password) => {
    const { data } = await authApi.login(email, password)
    setToken(data.access_token)
    rememberClock(data.access_token)
    setState({ user: data.user, status: 'authenticated', notice: null, expired: false })
    return data.user
  }, [])

  const staySignedIn = useCallback(async () => {
    const { data } = await authApi.refresh()
    setToken(data.access_token)
    rememberClock(data.access_token)
  }, [])

  // Any answer of 401 ends the session through SESSION_EXPIRED_EVENT; the server decides, not this clock.
  const checkSession = useCallback(() => { authApi.getMe().catch(() => {}) }, [])

  /**
   * options.notice     – message to show on the login page afterwards
   * options.callServer – set false when the token is already known to be invalid
   */
  const logout = useCallback(async ({ notice = null, callServer = true } = {}) => {
    if (callServer) {
      try {
        await authApi.logout()
      } catch {
        // Token may already be invalid; logging out locally is what matters.
      }
    }
    clearToken()
    setState({ user: null, status: 'anonymous', notice, expired: false })
  }, [])

  const hasRole = useCallback(
    (...roles) => Boolean(state.user && roles.includes(state.user.role)),
    [state.user],
  )

  const value = useMemo(
    () => ({ ...state, login, logout, hasRole }),
    [state, login, logout, hasRole],
  )

  return (
    <AuthContext.Provider value={value}>
      {state.user && <SessionWarning onEnd={checkSession} onStay={staySignedIn} />}
      {children}
    </AuthContext.Provider>
  )
}
