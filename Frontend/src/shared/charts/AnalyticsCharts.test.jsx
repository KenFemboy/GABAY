import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import { HBarChart, SegmentedBar } from './AnalyticsCharts'

const wrap = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>)

describe('HBarChart', () => {
  it('prints every value with its label and links to the drill-down', () => {
    wrap(<HBarChart rows={[
      { key: 'met', label: 'Met', value: 4, color: '#0aac23', icon: '✓', to: '/analytics/drilldown?metric=goal_status&value=met' },
      { key: 'below', label: 'Below aim', value: 0, color: '#f18a59', icon: '▼' },
    ]} />)
    const link = screen.getByRole('link', { name: 'Met: 4. Show the list' })
    expect(link).toHaveAttribute('href', '/analytics/drilldown?metric=goal_status&value=met')
    expect(screen.getByText('Below aim')).toBeInTheDocument()
    expect(screen.getByText('0')).toBeInTheDocument()
  })
})

describe('SegmentedBar', () => {
  it('describes the whole for screen readers and lists every part', () => {
    wrap(<SegmentedBar parts={[
      { key: 'final', label: 'Finalized', value: 3, color: '#257de0' },
      { key: 'draft', label: 'Draft only', value: 1, color: '#f47230' },
    ]} totalLabel="IEP coverage" />)
    expect(screen.getByRole('img', { name: 'IEP coverage: Finalized 3, Draft only 1' })).toBeInTheDocument()
    expect(screen.getByText('75%')).toBeInTheDocument()
    expect(screen.getByText('Draft only')).toBeInTheDocument()
  })

  it('draws an empty track when everything is zero', () => {
    wrap(<SegmentedBar parts={[{ key: 'a', label: 'A', value: 0, color: '#257de0' }]} totalLabel="Nothing" />)
    expect(screen.getByRole('img', { name: 'Nothing: A 0' })).toBeInTheDocument()
  })
})
