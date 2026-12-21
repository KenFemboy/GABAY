import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import { NO_ACCESS_EVENT } from '../api/client'

/**
 * When the server refuses a page's data for this role, go home; the home page says why.
 * Refused button actions (anything but GET) stay on their page with their own message.
 */
export default function NoAccessWatcher() {
  const navigate = useNavigate()
  const { pathname } = useLocation()

  useEffect(() => {
    const onNoAccess = () => {
      if (pathname !== '/dashboard') navigate('/dashboard', { replace: true, state: { noAccess: true } })
    }
    window.addEventListener(NO_ACCESS_EVENT, onNoAccess)
    return () => window.removeEventListener(NO_ACCESS_EVENT, onNoAccess)
  }, [navigate, pathname])

  return null
}
