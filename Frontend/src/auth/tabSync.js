/**
 * The open tabs of this browser share one session. The token itself stays in each tab's
 * sessionStorage, so closing every tab still ends the session (good on shared computers).
 *
 * Messages on the channel:
 *   { type: 'ask', id }                          a new tab asks for the session
 *   { type: 'token', to, token, clock }          the answer of a signed-in tab
 *   { type: 'session', token, clock, user }      signed in, stayed signed in or changed the password
 *   { type: 'signout', notice, expired }         signed out or the session ended
 */
const CHANNEL = 'gabay.session'
export const ASK_MS = 300

/** A channel to the other tabs; every method does nothing where the browser has no BroadcastChannel. */
export function openTabSync() {
  let channel = null
  try {
    if (typeof BroadcastChannel === 'function') channel = new BroadcastChannel(CHANNEL)
  } catch {
    channel = null
  }
  const listeners = new Set()
  if (channel) channel.onmessage = (event) => listeners.forEach((listener) => listener(event.data))

  const post = (message) => {
    try {
      channel?.postMessage(message)
    } catch {
      // the other tabs find out on their next request
    }
  }
  const subscribe = (listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }
  /** Resolves to { token, clock } from another open tab, or null when none answers in time. */
  const ask = (waitMs = ASK_MS) => {
    if (!channel) return Promise.resolve(null)
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    return new Promise((resolve) => {
      const done = (answer) => {
        clearTimeout(timer)
        stop()
        resolve(answer)
      }
      const timer = setTimeout(() => done(null), waitMs)
      const stop = subscribe((message) => {
        if (message?.type === 'token' && message.to === id && message.token) done({ token: message.token, clock: message.clock })
      })
      post({ type: 'ask', id })
    })
  }
  const close = () => {
    listeners.clear()
    try {
      channel?.close()
    } catch {
      // already closed
    }
  }
  return { available: Boolean(channel), post, subscribe, ask, close }
}
