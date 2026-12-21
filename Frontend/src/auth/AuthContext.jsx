import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import * as authApi from '../api/authApi'
import { PASSWORD_CHANGE_EVENT, SESSION_EXPIRED_EVENT, clearToken, getToken, setToken } from '../api/client'
import { AuthContext } from './context'
import NoAccessWatcher from './NoAccessWatcher'
import { getClockOffset, rememberClock, setClockOffset } from './session'
import SessionWarning from './SessionWarning'
import { openTabSync } from './tabSync'

const hasChannel = () => typeof BroadcastChannel === 'function'

/**
 * status: 'loading'       – checking a stored token with GET /auth/me, or asking the other tabs
 *         'authenticated' – user is set
 *         'anonymous'     – no valid session
 * notice: message shown on the login page (e.g. password changed)
 * expired: the session reached its end; the login page words this itself
 *
 * The open tabs share the session (auth/tabSync.js): a new tab takes it from a signed-in tab,
 * and signing in, staying signed in and signing out reach every tab.
 */
export function AuthProvider({ children }) {
  const navigate = useNavigate()
  const [state, setState] = useState(() => ({
    user: null,
    status: getToken() || hasChannel() ? 'loading' : 'anonymous',
    notice: null,
    expired: false,
  }))
  const sync = useRef(null)
  // Read inside the tab listener, which is set up once.
  const userRef = useRef(null)
  const navigateRef = useRef(navigate)
  useEffect(() => {
    userRef.current = state.user
    navigateRef.current = navigate
  })

  useEffect(() => {
    let active = true
    const tabs = openTabSync()
    sync.current = tabs

    const stop = tabs.subscribe((message) => {
      if (message?.type === 'ask') {
        if (getToken()) tabs.post({ type: 'token', to: message.id, token: getToken(), clock: getClockOffset() })
      } else if (message?.type === 'session' && message.token && message.user) {
        setToken(message.token)
        setClockOffset(message.clock)
        const before = userRef.current
        setState({ user: message.user, status: 'authenticated', notice: null, expired: false })
        // Another account signed in: nobody should keep looking at the previous person's page.
        if (before && before.id !== message.user.id) navigateRef.current('/dashboard', { replace: true })
      } else if (message?.type === 'signout') {
        clearToken()
        setState({ user: null, status: 'anonymous', notice: message.notice ?? null, expired: Boolean(message.expired) })
      }
    })

    const start = async () => {
      if (!getToken()) {
        const shared = await tabs.ask()
        if (!active) return
        if (!shared) {
          setState((prev) => ({ ...prev, status: 'anonymous' }))
          return
        }
        setToken(shared.token)
        setClockOffset(shared.clock)
      }
      try {
        const { data } = await authApi.getMe()
        if (active) setState({ user: data, status: 'authenticated', notice: null, expired: false })
      } catch {
        if (!active) return
        clearToken()
        setState((prev) => ({ ...prev, user: null, status: 'anonymous' }))
      }
    }
    start()

    return () => {
      active = false
      stop()
      tabs.close()
      sync.current = null
    }
  }, [])

  useEffect(() => {
    const onExpired = (event) => {
      const notice = event.detail?.message ?? null
      const expired = event.detail?.code === 'token_expired'
      setState({ user: null, status: 'anonymous', notice, expired })
      sync.current?.post({ type: 'signout', notice, expired })
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  }, [])

  // The server says this account must choose its own password first: ProtectedRoute shows that page.
  useEffect(() => {
    const onMustChange = () => setState((s) => (s.user ? { ...s, user: { ...s.user, must_change_password: true } } : s))
    window.addEventListener(PASSWORD_CHANGE_EVENT, onMustChange)
    return () => window.removeEventListener(PASSWORD_CHANGE_EVENT, onMustChange)
  }, [])

  /** A new token for this device: kept here and handed to the other tabs. */
  const adoptToken = useCallback((token, user) => {
    setToken(token)
    rememberClock(token)
    sync.current?.post({ type: 'session', token, clock: getClockOffset(), user })
  }, [])

  const login = useCallback(async (email, password) => {
    const { data } = await authApi.login(email, password)
    adoptToken(data.access_token, data.user)
    setState({ user: data.user, status: 'authenticated', notice: null, expired: false })
    return data.user
  }, [adoptToken])

  const staySignedIn = useCallback(async () => {
    const { data } = await authApi.refresh()
    adoptToken(data.access_token, data.user ?? userRef.current)
  }, [adoptToken])

  /**
   * After a password change the server signs out every other device and hands this one a new
   * token. Returns false for an older server that answered 204 (this device is signed out too).
   */
  const passwordChanged = useCallback((data) => {
    if (!data?.access_token || !data.user) return false
    adoptToken(data.access_token, data.user)
    setState({ user: data.user, status: 'authenticated', notice: null, expired: false })
    return true
  }, [adoptToken])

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
    sync.current?.post({ type: 'signout', notice, expired: false })
  }, [])

  const hasRole = useCallback(
    (...roles) => Boolean(state.user && roles.includes(state.user.role)),
    [state.user],
  )

  const value = useMemo(
    () => ({ ...state, login, logout, hasRole, adoptToken, passwordChanged }),
    [state, login, logout, hasRole, adoptToken, passwordChanged],
  )

  return (
    <AuthContext.Provider value={value}>
      {state.user && <SessionWarning onEnd={checkSession} onStay={staySignedIn} />}
      {state.user && <NoAccessWatcher />}
      {children}
    </AuthContext.Provider>
  )
}
