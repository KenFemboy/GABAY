import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getNotifications, markNotificationsRead } from '../../api/notificationsApi'
import NotificationBell from './NotificationBell'
import NotificationsProvider, { POLL_MS } from './NotificationsProvider'

vi.mock('../../api/notificationsApi', () => ({ getNotifications: vi.fn(), markNotificationsRead: vi.fn() }))

const note = (id, kind, extra = {}) => ({
  id, kind, learner_id: 5, learner_name: 'Andrea M.', link: `/learners/5/${kind}`, details: {},
  created_at: '2026-12-21T01:30:00Z', read_at: null, ...extra,
})
const ITEMS = [
  note(3, 'report_ready'),
  note(2, 'goal_behind', { details: { goal: 2, status: 'below_aim' } }),
  note(1, 'account_unused', { learner_id: null, learner_name: null, details: { name: 'Ben Reyes' }, link: '/admin/users?search=ben', read_at: '2026-12-20T01:00:00Z' }),
]
const page = (unread, items = ITEMS) => ({ data: { items, total: items.length, unread } })

let visibility = 'visible'
const setVisibility = (value) => {
  visibility = value
  document.dispatchEvent(new Event('visibilitychange'))
}

function show() {
  return render(
    <MemoryRouter>
      <NotificationsProvider>
        <NotificationBell />
        <NotificationBell compact />
        <Routes>
          <Route element={<p>Home</p>} path="/" />
          <Route element={<p>Report page</p>} path="/learners/5/report_ready" />
        </Routes>
      </NotificationsProvider>
    </MemoryRouter>,
  )
}

describe('Notifications', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    visibility = 'visible'
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility })
    getNotifications.mockResolvedValue(page(2))
    markNotificationsRead.mockResolvedValue({ data: { unread: 0 } })
  })
  afterEach(() => vi.useRealTimers())

  it('shows how many are new in words, and plain sentences that link to the record', async () => {
    const user = userEvent.setup()
    show()
    const bell = await screen.findByRole('button', { name: /^Notifications\s*2 new$/ })
    expect(screen.getByRole('button', { name: 'Notifications, 2 new' })).toBeInTheDocument() // phone top bar
    await user.click(bell)
    const panel = screen.getByRole('dialog', { name: 'Notifications' })
    expect(within(panel).getByRole('heading', { name: 'Notifications' })).toHaveFocus()
    expect(within(panel).getByRole('link', { name: /Andrea M\.'s report is ready to check\s*New ·/ })).toHaveAttribute('href', '/learners/5/report_ready')
    expect(within(panel).getByText("Andrea M.'s goal 2 is falling behind")).toBeInTheDocument()
    expect(within(panel).getByText('Ben Reyes has not signed in yet, a week after the account was made')).toBeInTheDocument()
    expect(within(panel).getAllByText('New')).toHaveLength(2)

    await user.click(within(panel).getByRole('button', { name: 'Mark all as read' }))
    expect(markNotificationsRead).toHaveBeenCalledWith({ all: true })
    expect(within(panel).queryByText('New')).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Notifications' })).toHaveLength(2) // no count on either bell

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(bell).toHaveFocus()
  })

  it('opens a notification, marks it read and closes the panel', async () => {
    const user = userEvent.setup()
    show()
    await user.click(await screen.findByRole('button', { name: /^Notifications\s*2 new$/ }))
    await user.click(screen.getByRole('link', { name: /report is ready to check/ }))
    expect(await screen.findByText('Report page')).toBeInTheDocument()
    expect(markNotificationsRead).toHaveBeenCalledWith({ ids: [3] })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Notifications\s*1 new$/ })).toBeInTheDocument()
  })

  it('says when there is nothing', async () => {
    const user = userEvent.setup()
    getNotifications.mockResolvedValue(page(0, []))
    show()
    await user.click((await screen.findAllByRole('button', { name: 'Notifications' }))[0])
    expect(screen.getByText(/Nothing here yet/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark all as read' })).not.toBeInTheDocument()
  })

  it('checks every minute while the tab is visible, and announces new ones at most once a minute', async () => {
    vi.useFakeTimers()
    const live = () => document.querySelector('[aria-live="polite"]')
    show()
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(getNotifications).toHaveBeenCalledTimes(1)
    expect(live()).toHaveTextContent('') // the first load is not news

    getNotifications.mockResolvedValue(page(3))
    await act(() => vi.advanceTimersByTimeAsync(POLL_MS))
    expect(getNotifications).toHaveBeenCalledTimes(2)
    expect(live()).toHaveTextContent('You have 3 new notifications.')

    // Hidden tab: no checks. Visible again: one check at once.
    setVisibility('hidden')
    await act(() => vi.advanceTimersByTimeAsync(POLL_MS * 3))
    expect(getNotifications).toHaveBeenCalledTimes(2)
    getNotifications.mockResolvedValue(page(4))
    await act(async () => { setVisibility('visible'); await vi.advanceTimersByTimeAsync(0) })
    expect(getNotifications).toHaveBeenCalledTimes(3)
    expect(live()).toHaveTextContent('You have 4 new notifications.') // more than a minute after the last one

    getNotifications.mockResolvedValue(page(5))
    await act(() => vi.advanceTimersByTimeAsync(POLL_MS - 1000))
    expect(live()).toHaveTextContent('You have 4 new notifications.') // not yet: under a minute
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(live()).toHaveTextContent('You have 5 new notifications.')
  })
})
