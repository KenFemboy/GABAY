/**
 * When the signed-in session ends, from the token itself. Only for the warning and the sign-in
 * notice: the backend decides whether a token is still good.
 */
const CLOCK_KEY = 'gabay.clockOffset'
export const WARN_SECONDS = 120

function readClaims(token) {
  try {
    const body = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(body))
  } catch {
    return null
  }
}

/** Call with a token that was just issued: `iat` is the server's time now, so a wrong clock on this device can be corrected. */
export function rememberClock(token) {
  const issued = readClaims(token)?.iat
  if (!issued) return
  try {
    sessionStorage.setItem(CLOCK_KEY, String(Math.round(Date.now() / 1000 - issued)))
  } catch {
    // storage unavailable; the device clock is used as it is
  }
}

/** This tab's clock correction, to hand to another tab with the token (null when unknown). */
export function getClockOffset() {
  try {
    const value = sessionStorage.getItem(CLOCK_KEY)
    return value === null ? null : Number(value)
  } catch {
    return null
  }
}

/** Takes the clock correction another tab worked out (a token received later can't be used for that). */
export function setClockOffset(offset) {
  if (offset === null || offset === undefined || Number.isNaN(Number(offset))) return
  try {
    sessionStorage.setItem(CLOCK_KEY, String(Number(offset)))
  } catch {
    // storage unavailable; the device clock is used as it is
  }
}

/** Seconds until the token ends (0 or less: it has ended), or null when that can't be read. */
export function secondsLeft(token) {
  const ends = token ? readClaims(token)?.exp : null
  if (!ends) return null
  const offset = Number(sessionStorage.getItem(CLOCK_KEY)) || 0
  return Math.round(ends - (Date.now() / 1000 - offset))
}

/** Screens that save while you type (useAutosave / useLocalDraft). Elsewhere "it is saved" would not be true. */
const SAVING_SCREENS = /^\/learners\/\d+\/(log|ieps\/\d+|evaluations\/\d+)$/
export const savesByItself = (pathname = '') => SAVING_SCREENS.test(pathname)
