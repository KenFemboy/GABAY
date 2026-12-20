import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { getHome } from '../../api/homeApi'
import { AuthContext } from '../../auth/context'
import LanguageToggle from '../../shared/components/LanguageToggle'
import { LanguageProvider } from '../../shared/i18n/LanguageProvider'
import useT from '../../shared/i18n/useT'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import HomePage from './HomePage'

vi.mock('../../api/homeApi', () => ({ getHome: vi.fn() }))
vi.mock('../dashboard/DashboardSummary', () => ({ default: () => <p>School overview numbers</p> }))

const card = (key, tone, count, items = [], to = '/learners') => ({ key, tone, count, to, items })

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
