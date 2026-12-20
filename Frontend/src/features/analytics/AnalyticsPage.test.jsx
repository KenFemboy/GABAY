import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { getAnalyticsActivity, getAnalyticsDefinitions, getAnalyticsFilters, getAnalyticsOverview } from '../../api/analyticsApi'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import AnalyticsPage from './AnalyticsPage'

vi.mock('../../api/analyticsApi', () => ({
  getAnalyticsActivity: vi.fn(), getAnalyticsDefinitions: vi.fn(), getAnalyticsFilters: vi.fn(), getAnalyticsOverview: vi.fn(),
}))

const CASELOAD = { active_learners: 4, iep_finalized: 2, iep_draft_only: 1, iep_none: 1, iep_coverage_pct: 50,
  reviews_due_30d: 0, learners_by_grade: [{ grade: '1', count: 4 }] }
const ACTIVITY = { date_from: '2026-06-01', date_to: '2026-07-31', months: ['2026-06', '2026-07'],
  ilaw_per_month: [2, 3], progress_per_month: [4, 1], ilaw_total: 5, progress_total: 5, ilaw_linked: 3, ilaw_linked_pct: 60 }

const card = (title) => within(screen.getByRole('heading', { name: title }).closest('section'))

function show(goals, activity) {
  getAnalyticsOverview.mockResolvedValue({ data: { caseload: CASELOAD, goals } })
  getAnalyticsActivity.mockResolvedValue({ data: activity })
  renderWithAuth(<AnalyticsPage />, { user: USERS.head, route: '/analytics', path: '/analytics' })
}

describe('AnalyticsPage', () => {
  beforeEach(() => {
    getAnalyticsDefinitions.mockResolvedValue({ data: { metrics: {} } })
    getAnalyticsFilters.mockResolvedValue({ data: { school_years: ['2026-2027'], current_school_year: '2026-2027',
      grades: ['1'], sections: [] } })
  })

  it('shows the goal and activity charts when there is data', async () => {
    show({ goals_total: 3, goals_below_aim: 2, on_track_or_met_pct: 33, goals_by_status: { below_aim: 2, on_track: 1 },
      goals_by_domain_status: [{ domain: 'mathematics', statuses: { below_aim: 2, on_track: 1 } }] }, ACTIVITY)
    expect(await screen.findByText('ILAW linked to a goal')).toBeInTheDocument()
    expect(card('Goals by status').getByRole('link', { name: /Falling behind: 2/ })).toBeInTheDocument()
    expect(card('Goals by domain').getByText('Mathematics')).toBeInTheDocument()
    expect(card('Activity per month').getByText('60%')).toBeInTheDocument()
  })

  it('explains the empty cards when there are no goals or activity', async () => {
    show({ goals_total: 0, goals_below_aim: 0, on_track_or_met_pct: null, goals_by_status: {}, goals_by_domain_status: [] },
      { ...ACTIVITY, ilaw_per_month: [0, 0], progress_per_month: [0, 0], ilaw_total: 0, progress_total: 0, ilaw_linked: 0, ilaw_linked_pct: null })
    expect(await screen.findByText(/No ILAW activities or progress records between/)).toBeInTheDocument()
    expect(card('Goals by status').getByText(/No goals to track yet/)).toBeInTheDocument()
    expect(card('Goals by domain').getByText(/Goals appear here by domain/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Falling behind: / })).not.toBeInTheDocument()
  })
})
