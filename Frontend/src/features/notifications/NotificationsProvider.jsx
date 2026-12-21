import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { getNotifications, markNotificationsRead } from '../../api/notificationsApi'
import useT from '../../shared/i18n/useT'
import { NotificationsContext } from './context'
import NotificationsPanel from './NotificationsPanel'

export const POLL_MS = 60_000
export const ANNOUNCE_GAP_MS = 60_000
const PAGE = 20

/**
 * Loads the signed-in user's notifications once a minute while the tab is visible (and at once
 * when it becomes visible again), and says "2 new notifications" to screen readers at most
 * once a minute. One provider for the whole app shell, so the sidebar and the phone top bar
 * share one request. No e-mail or push.
 */
export default function NotificationsProvider({ children }) {
  const { t } = useT()
  const [data, setData] = useState({ items: [], unread: 0, total: 0, loaded: false })
  const [panelOpen, setPanelOpen] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const seenUnread = useRef(null)
  const lastSpoken = useRef(0)
  const spokenTimer = useRef(null)

  const refresh = useCallback(() => getNotifications({ limit: PAGE })
    .then(({ data: page }) => setData({ ...page, loaded: true }))
    .catch(() => {}), []) // the bell stays as it was; the next check tries again

  useEffect(() => {
    let timer = null
    const start = () => {
      clearInterval(timer)
      timer = null
      if (document.visibilityState === 'hidden') return
      refresh()
      timer = setInterval(refresh, POLL_MS)
    }
    start()
    document.addEventListener('visibilitychange', start)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', start)
    }
  }, [refresh])

  // Speak when the unread count goes up, not on the first load, and not more than once a minute.
  useEffect(() => {
    if (!data.loaded) return
    const before = seenUnread.current
    seenUnread.current = data.unread
    if (before === null || data.unread <= before) return
    const speak = () => {
      lastSpoken.current = Date.now()
      spokenTimer.current = null
      setAnnouncement(t('notify.announce', { count: seenUnread.current }))
    }
    const wait = lastSpoken.current + ANNOUNCE_GAP_MS - Date.now()
    if (wait <= 0) speak()
    else if (!spokenTimer.current) spokenTimer.current = setTimeout(speak, wait)
  }, [data.loaded, data.unread, t])
  useEffect(() => () => clearTimeout(spokenTimer.current), [])

  const markAll = useCallback(async () => {
    const { data: result } = await markNotificationsRead({ all: true })
    const now = new Date().toISOString()
    seenUnread.current = result.unread
    setData((d) => ({ ...d, unread: result.unread, items: d.items.map((n) => (n.read_at ? n : { ...n, read_at: now })) }))
  }, [])

  const markOne = useCallback((id) => {
    const now = new Date().toISOString()
    setData((d) => {
      const wasUnread = d.items.some((n) => n.id === id && !n.read_at)
      const unread = wasUnread ? Math.max(0, d.unread - 1) : d.unread
      seenUnread.current = unread
      return { ...d, unread, items: d.items.map((n) => (n.id === id && !n.read_at ? { ...n, read_at: now } : n)) }
    })
    return markNotificationsRead({ ids: [id] }).catch(() => {})
  }, [])

  const openPanel = useCallback(() => setPanelOpen(true), [])
  const closePanel = useCallback(() => setPanelOpen(false), [])

  const value = useMemo(() => ({
    ...data,
    panelOpen,
    openPanel,
    closePanel,
    markAll,
    markOne,
    refresh,
  }), [data, panelOpen, openPanel, closePanel, markAll, markOne, refresh])

  return (
    <NotificationsContext.Provider value={value}>
      {children}
      <p aria-live="polite" className="sr-only">{announcement}</p>
      {panelOpen && <NotificationsPanel />}
    </NotificationsContext.Provider>
  )
}
