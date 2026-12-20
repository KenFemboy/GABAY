import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { getAnalyticsDrilldown } from '../../api/analyticsApi'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import DrilldownPage from './DrilldownPage'

vi.mock('../../api/analyticsApi', () => ({ getAnalyticsDrilldown: vi.fn() }))

describe('DrilldownPage', () => {


  it('lists the goals behind a status number, with icon and label', async () => {
    getAnalyticsDrilldown.mockResolvedValue({ data: { metric: 'goal_status', value: 'below_aim', kind: 'goals', total: 1,
      learners: [], goals: [{ learner_id: 5, learner_name: 'Elias Estrada', learner_code: 'QA-0005', goal_id: 11,
        goal_number: 2, domain: 'mathematics', statement: 'Will subtract two-digit numbers with 80% accuracy.',
        status: 'below_aim', latest: 41, target: 80, unit: 'percent' }] } })
    renderWithAuth(<DrilldownPage />, { user: USERS.coordinator,
      route: '/analytics/drilldown?metric=goal_status&value=below_aim&school_year=2026-2027', path: '/analytics/drilldown' })
    expect(await screen.findByRole('heading', { name: /Goals: Falling behind/i })).toBeInTheDocument()
    expect(screen.getByText(/1 goal$/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Elias Estrada' })).toHaveAttribute('href', '/learners/5?tab=progress')
    expect(screen.getByText('41%')).toBeInTheDocument()
    expect(getAnalyticsDrilldown).toHaveBeenCalledWith({ metric: 'goal_status', value: 'below_aim', school_year: '2026-2027' })
    expect(screen.getByRole('link', { name: /Back to Analytics/ })).toHaveAttribute('href', '/analytics?school_year=2026-2027')
  })

  it('lists learners and handles an empty list', async () => {
    getAnalyticsDrilldown.mockResolvedValue({ data: { kind: 'learners', total: 0, learners: [], goals: [] } })
    renderWithAuth(<DrilldownPage />, { user: USERS.head, route: '/analytics/drilldown?metric=iep_none&school_year=2026-2027',
      path: '/analytics/drilldown' })
    expect(await screen.findByText('Nothing to list for this number.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Learners without an IEP' })).toBeInTheDocument()
  })

  it('shows errors', async () => {
    getAnalyticsDrilldown.mockImplementation(() => Promise.reject({ response: { data: { error: { message: 'Unknown metric.' } } } }))
    renderWithAuth(<DrilldownPage />, { user: USERS.head, route: '/analytics/drilldown?metric=nope', path: '/analytics/drilldown' })
    expect(await screen.findByRole('alert')).toHaveTextContent('Unknown metric.')
  })
})
