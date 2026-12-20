import { Clock } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'

import { getToken } from '../api/client'
import { primaryButtonClass } from '../shared/forms/styles'
import useT from '../shared/i18n/useT'
import { savesByItself, secondsLeft, WARN_SECONDS } from './session'

const CHECK_MS = 5000

function minutesLeft() {
  const left = secondsLeft(getToken())
  return left === null || left > WARN_SECONDS ? null : Math.max(1, Math.ceil(left / 60))
}

/**
 * Shows on every signed-in screen two minutes before the session ends.
 * onStay() renews the session; onEnd() asks the server whether it is over.
 */
export default function SessionWarning({ onStay, onEnd }) {
  const { t } = useT()
  const { pathname } = useLocation()
  const [minutes, setMinutes] = useState(minutesLeft)
  const [state, setState] = useState('idle') // idle | busy | failed

  const check = useCallback(() => {
    setMinutes(minutesLeft())
    const left = secondsLeft(getToken())
    // Offline, nobody can sign in again: leave the screen and its draft alone until the connection is back.
    if (left !== null && left <= 0 && navigator.onLine) onEnd()
  }, [onEnd])

  useEffect(() => {
    const timer = setInterval(check, CHECK_MS)
    document.addEventListener('visibilitychange', check) // timers sleep with the laptop or the phone
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [check])

  const stay = async () => {
    setState('busy')
    try {
      await onStay()
      setState('idle')
      setMinutes(minutesLeft())
    } catch {
      setState('failed')
    }
  }

  if (minutes === null) return null
  return (
    <div className="sticky top-0 z-30 border-b border-amber-border bg-amber-tint px-4 py-3 text-amber-text">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2">
        <Clock aria-hidden="true" className="h-5 w-5 shrink-0" />
        <p className="min-w-0 flex-1 basis-64" role="status">
          <strong>{t('session.ending', { count: minutes })}</strong>{' '}
          {t(state === 'failed' ? 'session.failed' : savesByItself(pathname) ? 'session.saved' : 'session.saveFirst')}
        </p>
        <button className={primaryButtonClass} disabled={state === 'busy'} onClick={stay} type="button">{t('session.stay')}</button>
      </div>
    </div>
  )
}
