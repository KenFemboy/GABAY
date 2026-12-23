import axios from 'axios'

// sessionStorage: the token is dropped when the browser tab closes, which suits shared school
// computers. Open tabs share it through auth/tabSync.js, so the session ends when the last tab
// closes. Backend authorization remains the real boundary.
const TOKEN_KEY = 'gabay.accessToken'
export const SESSION_EXPIRED_EVENT = 'gabay:session-expired'
/** A page's data was refused for this role (403 "forbidden" on a GET): the app goes home and says so. */
export const NO_ACCESS_EVENT = 'gabay:no-access'
/** The account still has a one-time password: only "Choose your own password" works (403). */
export const PASSWORD_CHANGE_EVENT = 'gabay:password-change-required'

export function getToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token) {
  sessionStorage.setItem(TOKEN_KEY, token)
}

export function clearToken() {
  try {
    sessionStorage.removeItem(TOKEN_KEY)
  } catch {
    // storage unavailable; nothing to clear
  }
}

const client = axios.create({
  // In dev, /api is passed to the API by the Vite server (vite.config.js); a deployed site sets its full API address.
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
})

client.interceptors.request.use((config) => {
  const token = getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

client.interceptors.response.use(
  (response) => response,
  (error) => {
    const sent = error.config?.headers?.Authorization
    // Only the token in use counts: an older one may be refused after "Stay signed in" or a
    // password change in another tab, and that does not end this session.
    const current = Boolean(sent) && sent === `Bearer ${getToken()}`
    const isGet = (error.config?.method ?? 'get').toLowerCase() === 'get'
    if (error.response?.status === 403 && current && isGet && error.response.data?.error?.code === 'forbidden') {
      window.dispatchEvent(new CustomEvent(NO_ACCESS_EVENT))
    }
    if (error.response?.status === 403 && current && error.response.data?.error?.code === 'password_change_required') {
      window.dispatchEvent(new CustomEvent(PASSWORD_CHANGE_EVENT))
    }
    if (error.response?.status === 401 && current) {
      clearToken()
      const apiError = error.response.data?.error
      window.dispatchEvent(
        new CustomEvent(SESSION_EXPIRED_EVENT, {
          detail: {
            code: apiError?.code,
            message: apiError?.message || 'Your session has ended. Please sign in again.',
          },
        }),
      )
    }
    return Promise.reject(error)
  },
)

export default client
