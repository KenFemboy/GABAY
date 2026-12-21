import { useEffect, useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'

import { getHealth } from '../api/systemApi'
import useAuth from '../auth/useAuth'
import { LEARNER_READER_ROLES } from '../features/learners/constants'
import NotificationsProvider from '../features/notifications/NotificationsProvider'
import LearnerSearch from '../features/learners/LearnerSearch'
import { deleteDrafts, waitingDrafts } from '../features/quicklog/drafts'
import MobileBottomNav from '../shared/components/MobileBottomNav'
import Sidebar from '../shared/components/Sidebar'
import useConfirm from '../shared/hooks/useConfirm'
import useT from '../shared/i18n/useT'

/** Signed-in pages: sidebar + content (the sidebar stacks above the content on narrow screens). */
export default function AppShell() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { t } = useT()
  const [confirm, confirmDialog] = useConfirm()
  const [apiStatus, setApiStatus] = useState('checking')

  useEffect(() => {
    let active = true
    getHealth()
      .then(({ data }) => { if (active) setApiStatus(data.status === 'ok' ? 'connected' : 'degraded') })
      .catch(() => { if (active) setApiStatus('unavailable') })
    return () => { active = false }
  }, [])

  const handleSignOut = async () => {
    // Unsaved quick logs stay in this browser after sign-out: on a shared phone they should go.
    const drafts = waitingDrafts(user.id).length
    if (drafts > 0) {
      const remove = await confirm({
        title: t('signOut.drafts.title', { count: drafts }),
        message: t('signOut.drafts.text'),
        confirmLabel: t('signOut.drafts.delete'),
        cancelLabel: t('signOut.drafts.keep'),
        focusConfirm: true,
        dismissable: true,
      })
      if (remove === null) return // Esc: stay signed in
      if (remove) deleteDrafts(user.id)
    }
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <NotificationsProvider>
      <div className="min-h-screen bg-ground text-ink md:flex">
        <Sidebar apiStatus={apiStatus} onSignOut={handleSignOut} user={user} />
        <main className="min-w-0 flex-1 px-4 pt-5 pb-24 sm:px-6 md:px-10 md:py-8">
          <div className="mx-auto max-w-6xl">
            {/* Phones have no room for it: there, "Learners" in the bottom bar opens the list with its own search. */}
            {LEARNER_READER_ROLES.includes(user.role) && <LearnerSearch className="mb-6 max-md:hidden" />}
            <Outlet />
          </div>
        </main>
        <MobileBottomNav role={user.role} />
      </div>
      {confirmDialog}
    </NotificationsProvider>
  )
}
