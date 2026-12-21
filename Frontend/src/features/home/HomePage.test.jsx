import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { getHome } from '../../api/homeApi'
import { listLearners } from '../../api/learnersApi'
import { AuthContext } from '../../auth/context'
import LanguageToggle from '../../shared/components/LanguageToggle'
import { LanguageProvider } from '../../shared/i18n/LanguageProvider'
import useT from '../../shared/i18n/useT'
import { ToastProvider } from '../../shared/toast/ToastProvider'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import HomePage from './HomePage'

vi.mock('../../api/homeApi', () => ({ getHome: vi.fn() }))
vi.mock('../../api/learnersApi', () => ({ listLearners: vi.fn() }))
vi.mock('../dashboard/DashboardSummary', () => ({ default: () => <p>School overview numbers</p> }))

const card = (key, tone, count, items = [], to = '/learners') => ({ key, tone, count, to, items })
/** A local date `days` from today as YYYY-MM-DD. */
const inDays = (days) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const STEPS = { total: 9, steps: [
  { key: 'report', count: 4 }, { key: 'findings', count: 0 }, { key: 'goals', count: 2 }, { key: 'iep', count: 1 }, { key: 'tracking', count: 2 },
] }

describe('HomePage', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('shows the Coordinator a to-do list with one action per card', async () => {
    getHome.mockResolvedValue({ data: { role: 'sned_coordinator', school_year: '2026-2027', cards: [
      card('goals_behind', 'alert', 2, [], '/progress/attention'),
      card('reports_to_check', 'check', 3, [{ label: 'Elias Estrada', sublabel: '2026-11-20', to: '/learners/5/assessments/2/review' }]),
      card('reports_reading', 'reading', 1),
    ] } })
    renderWithAuth(<HomePage />, { user: USERS.coordinator })
    expect(await screen.findByRole('heading', { name: '3 reports need your check' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Hello, Cora' })).toBeInTheDocument()
    expect(screen.getByText('School year 2026-2027')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See alerts' })).toHaveAttribute('href', '/progress/attention')
    expect(screen.getByRole('link', { name: /Elias Estrada/ })).toHaveAttribute('href', '/learners/5/assessments/2/review')
    // "Being read" has no button: GABAY will tell the user.
    expect(screen.getByText('We will let you know')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Everything else' })).toHaveTextContent('Learners')
  })

  it('shows the Coordinator where the learners are and what is coming up', async () => {
    getHome.mockResolvedValue({ data: { role: 'sned_coordinator', school_year: '2026-2027', cards: [], steps: STEPS, coming_up: [
      { date: inDays(3), kind: 'annual_review', label: 'Carlo Perez', learner_id: 3, to: '/learners/3/ieps/4', count: 1 },
      { date: inDays(12), kind: 'goal_review', label: 'Ana Cruz', learner_id: 5, to: '/learners/5?tab=progress', count: 3 },
      { date: inDays(20), kind: 'year_end', label: '2026-2027', learner_id: null, to: null, count: 1 },
    ] } })
    renderWithAuth(<HomePage />, { user: USERS.coordinator })
    expect(await screen.findByRole('heading', { name: 'Where your learners are' })).toBeInTheDocument()
    expect(screen.getByText('9 active learners')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '1 · Report: 4 learners' })).toHaveAttribute('href', '/learners?step=report')
    expect(screen.getByRole('link', { name: '2 · Findings: 0 learners' })).toHaveAttribute('href', '/learners?step=findings')
    expect(screen.getByRole('link', { name: 'See all learners' })).toHaveAttribute('href', '/learners')
    expect(screen.getByRole('link', { name: /IEP review: Carlo Perez\s*In 3 days/ })).toHaveAttribute('href', '/learners/3/ieps/4')
    expect(screen.getByRole('link', { name: /Progress check: Ana Cruz\s*In 12 days · 3 goals/ })).toHaveAttribute('href', '/learners/5?tab=progress')
    expect(screen.getByText('School year 2026-2027 ends')).not.toHaveAttribute('href')
    // Nothing to do: the overview is still there.
    expect(screen.getByText(/Nothing needs your attention/)).toBeInTheDocument()
  })

  it('says when nothing is coming up, and has no overview for other roles', async () => {
    getHome.mockResolvedValue({ data: { role: 'sned_coordinator', school_year: '2026-2027', cards: [], steps: STEPS, coming_up: [] } })
    const { unmount } = renderWithAuth(<HomePage />, { user: USERS.coordinator })
    expect(await screen.findByText('Nothing in the next 30 days.')).toBeInTheDocument()
    unmount()
    getHome.mockResolvedValue({ data: { role: 'school_head', school_year: '2026-2027', cards: [], steps: null, coming_up: null } })
    renderWithAuth(<HomePage />, { user: USERS.head })
    expect(await screen.findByText('School overview numbers')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Where your learners are' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add a report' })).not.toBeInTheDocument()
  })

  it('lets the Coordinator add a learner, or pick one and add a report', async () => {
    const user = userEvent.setup()
    getHome.mockResolvedValue({ data: { role: 'sned_coordinator', school_year: '2026-2027', cards: [], steps: STEPS, coming_up: [] } })
    listLearners.mockResolvedValue({ data: { total: 1, items: [
      { id: 7, full_name: 'Carlo Perez', grade_level: '3', section: 'Rosal', learner_code: 'L-7', status: 'active' }] } })
    renderWithAuth(<HomePage />, { user: USERS.coordinator, extraRoutes: <Route element={<p>Add a report page</p>} path="/learners/:learnerId/reports/new" /> })
    expect(await screen.findByRole('link', { name: 'Add a learner' })).toHaveAttribute('href', '/learners/new')
    const add = screen.getByRole('button', { name: 'Add a report' })

    await user.click(add)
    let dialog = screen.getByRole('dialog', { name: 'Add a report for which learner?' })
    expect(within(dialog).getByRole('combobox', { name: 'Learner name or code' })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(add).toHaveFocus()

    await user.click(add)
    dialog = screen.getByRole('dialog', { name: 'Add a report for which learner?' })
    await user.type(within(dialog).getByRole('combobox'), 'Car')
    await user.click(await within(dialog).findByRole('option', { name: /Carlo Perez/ }))
    expect(await screen.findByText('Add a report page')).toBeInTheDocument()
    expect(listLearners).toHaveBeenLastCalledWith({ search: 'Car', limit: 6 })
  })

  it('says why when it was opened instead of a page this role cannot use', async () => {
    getHome.mockResolvedValue({ data: { role: 'teacher', school_year: '2026-2027', cards: [] } })
    renderWithAuth(<ToastProvider><HomePage /></ToastProvider>, { user: USERS.teacher, route: { pathname: '/dashboard', state: { noAccess: true } } })
    expect(await screen.findByText("You don't have access to that page.")).toBeInTheDocument()
  })

  describe('for a Teacher', () => {
    const week = () => getHome.mockResolvedValue({ data: { role: 'teacher', school_year: '2026-2027', cards: [
      card('goals_behind', 'alert', 1, [{ label: 'Kiko Castro', sublabel: 'Goal 2', to: '/learners/9?tab=progress', learner_id: 9 }], '/progress/attention'),
      card('logged_week', 'done', 1, [{ label: 'Kiko Castro', sublabel: '2026-11-24', to: '/learners/9/log', learner_id: 9 }], '/learners/9/log'),
      card('log_week', 'check', 1, [{ label: 'Bea Bernal', sublabel: '', to: '/learners/7/log', learner_id: 7 }], '/learners/7/log'),
    ] } })

    it('shows one Log the week button and one card per learner', async () => {
      week()
      renderWithAuth(<HomePage />, { user: USERS.teacher })
      expect(await screen.findByRole('heading', { name: 'My learners this week' })).toBeInTheDocument()
      expect(screen.getByText(/^Week of \w+ \d+$/)).toBeInTheDocument()
      expect(screen.getByText('1 of 2 not logged this week')).toBeInTheDocument()
      // The big button starts with the first learner that is not logged yet.
      expect(screen.getByRole('link', { name: 'Log the week' })).toHaveAttribute('href', '/learners/7/log')
      expect(screen.getByText('Not logged this week')).toBeInTheDocument()
      expect(screen.getByText('Logged Tuesday')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'View the progress of Kiko Castro' })).toHaveAttribute('href', '/learners/9?tab=progress')
      // A Teacher cannot open the alerts page, so the card links to the learner instead.
      expect(screen.getByRole('link', { name: /Kiko Castro\s*Goal 2/ })).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'See alerts' })).not.toBeInTheDocument()
    })

    it('says which logs are waiting on this device when there is no connection', async () => {
      week()
      localStorage.setItem(`gabay.quicklog.${USERS.teacher.id}.9`, '{}')
      localStorage.setItem('gabay.quicklog.999.7', '{}') // another account on the same device
      const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
      const { unmount } = renderWithAuth(<HomePage />, { user: USERS.teacher })
      expect(await screen.findByText('You are offline.')).toBeInTheDocument()
      expect(screen.getByText(/^1 log is kept on this device/)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Log the week for Kiko Castro' })).toBeInTheDocument()
      unmount()
      online.mockReturnValue(true)
      renderWithAuth(<HomePage />, { user: USERS.teacher })
      expect(await screen.findByText('A log is waiting to be saved')).toBeInTheDocument()
      expect(screen.queryByText('You are offline.')).not.toBeInTheDocument()
      online.mockRestore()
    })
  })

  it('shows the School Head the overview and the Admin system health', async () => {
    getHome.mockResolvedValue({ data: { role: 'school_head', school_year: '2026-2027', cards: [] } })
    const { unmount } = renderWithAuth(<HomePage />, { user: USERS.head })
    expect(await screen.findByText('School overview numbers')).toBeInTheDocument()
    expect(screen.getByText(/Nothing needs your attention/)).toBeInTheDocument()
    unmount()

    getHome.mockResolvedValue({ data: { role: 'system_admin', school_year: '2026-2027', cards: [
      card('system_health', 'alert', 1, [{ label: 'database', sublabel: 'ok' }, { label: 'reading', sublabel: 'missing' },
        { label: 'storage', sublabel: 'local' }], '/admin/audit')] } })
    renderWithAuth(<HomePage />, { user: USERS.admin })
    expect(await screen.findByText('Not installed')).toBeInTheDocument()
    expect(screen.getByText('Reading reports')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Reading reports is not working' })).toBeInTheDocument()
  })

  it('lists recently finished IEPs and evaluations for the School Head, to open but not to approve', async () => {
    getHome.mockResolvedValue({ data: { role: 'school_head', school_year: '2026-2027', cards: [
      card('recent_ieps', 'info', 7, [{ label: 'Liza Torres', sublabel: 'v2', to: '/learners/4/ieps/8', learner_id: 4,
        finalized_at: '2027-01-09T12:00:00', finalized_by_name: 'Maria Reyes', goal_count: 4 }]),
      card('recent_evaluations', 'info', 1, [{ label: 'Carlo Gomez', sublabel: '2026-2027', to: '/learners/3/evaluations/2', learner_id: 3 }]),
    ] } })
    const { unmount } = renderWithAuth(<HomePage />, { user: USERS.head })
    const list = await screen.findByRole('region', { name: 'Recently finished' })
    expect(within(list).getByText('IEP for Liza Torres')).toBeInTheDocument()
    expect(within(list).getByText('Finalized Jan 9 by Maria Reyes · 4 goals · Version 2')).toBeInTheDocument()
    expect(within(list).getByText('School year 2026-2027')).toBeInTheDocument() // an item without the details
    expect(within(list).getByRole('link', { name: 'Open the IEP for Liza Torres' })).toHaveAttribute('href', '/learners/4/ieps/8')
    expect(within(list).getByRole('link', { name: 'Open the year-end evaluation for Carlo Gomez' })).toHaveAttribute('href', '/learners/3/evaluations/2')
    expect(within(list).getByText('6 more in the last 30 days')).toBeInTheDocument()
    expect(screen.getByText('Everything here is view only.')).toBeInTheDocument()
    expect(screen.getByText(/Nothing needs your attention/)).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    unmount()

    getHome.mockResolvedValue({ data: { role: 'school_head', school_year: '2026-2027', cards: [] } })
    renderWithAuth(<HomePage />, { user: USERS.head })
    expect(await screen.findByText('No IEP or evaluation was finalized in the last 30 days.')).toBeInTheDocument()
  })

  it('gives the Administrator cards that say why they matter, with links they can open', async () => {
    getHome.mockResolvedValue({ data: { role: 'system_admin', school_year: '2026-2027', cards: [
      card('unusual_signins', 'alert', 1, [{ label: 'tomas@example.test', sublabel: '6', to: null }], '/admin/audit?category=auth'),
      card('accounts_waiting', 'check', 2, [
        { label: 'Lea Garcia', sublabel: 'teacher', to: '/admin/users?search=lea%40example.test' },
        { label: 'Carmen Villanueva', sublabel: 'sned_coordinator', to: '/admin/users?search=carmen%40example.test' },
      ], '/admin/users?status=waiting'),
      card('teachers_unassigned', 'check', 1, [{ label: 'Lea Garcia', sublabel: '2026-2027', to: '/admin/users' }], '/admin/users?role=teacher'),
      card('system_health', 'done', 0, [{ label: 'database', sublabel: 'ok' }], '/admin/health'),
    ] } })
    renderWithAuth(<HomePage />, { user: USERS.admin })
    expect(await screen.findByText('3 things need you today.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Unusual sign-ins on 1 account' })).toBeInTheDocument()
    expect(screen.getByText('6 failed sign-ins')).toBeInTheDocument()
    expect(screen.getByText(/They have never signed in/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Carmen Villanueva\s*SNED Coordinator/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Review accounts' })).toHaveAttribute('href', '/admin/users?status=waiting')
    expect(screen.getByRole('link', { name: 'See teachers' })).toHaveAttribute('href', '/admin/users?role=teacher')
    expect(screen.getByRole('link', { name: 'See the audit log' })).toHaveAttribute('href', '/admin/audit?category=auth')
    expect(screen.getByRole('heading', { name: 'System is working' })).toBeInTheDocument()
  })

  it('reports errors', async () => {
    getHome.mockRejectedValue({ response: { data: { error: { message: 'Server unavailable.' } } } })
    renderWithAuth(<HomePage />, { user: USERS.coordinator })
    expect(await screen.findByRole('alert')).toHaveTextContent('Server unavailable.')
  })
})

function Switcher() {
  const { t } = useT()
  return (
    <>
      <LanguageToggle />
      <p>{t('home.card.reports_to_check', { count: 2 })}</p>
    </>
  )
}

describe('language toggle', () => {
  // fil.js holds English copies marked TODO until a human translator fills it in (Stage 17),
  // so this checks the switch itself, not Filipino wording.
  it('switches the page language and remembers the choice', async () => {
    localStorage.clear()
    render(
      <LanguageProvider>
        <AuthContext.Provider value={{ user: USERS.coordinator }}>
          <MemoryRouter><Switcher /></MemoryRouter>
        </AuthContext.Provider>
      </LanguageProvider>,
    )
    expect(screen.getByText('2 reports need your check')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'FIL' }))
    expect(screen.getByRole('button', { name: 'FIL' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('2 reports need your check')).toBeInTheDocument()  // English copy until translated
    expect(document.documentElement.lang).toBe('fil')
    expect(localStorage.getItem('gabay.lang')).toBe('fil')
  })
})
