import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import StepTracker from './StepTracker'

const STEPS = [
  { key: 'report', state: 'done', detail: '1 report(s) read' },
  { key: 'findings', state: 'needs_check', detail: 'Findings are ready to check' },
  { key: 'goals', state: 'not_started', detail: 'Waiting for approved findings' },
  { key: 'iep', state: 'not_started', detail: 'No IEP for this school year' },
  { key: 'tracking', state: 'not_started', detail: 'Starts when the IEP is finalized' },
]
const linkFor = (key) => `/learners/5?tab=${key}`

describe('StepTracker', () => {
  it('shows the five steps, marks the current one and offers to continue', () => {
    render(<MemoryRouter><StepTracker current="findings" linkFor={linkFor} steps={STEPS} /></MemoryRouter>)
    const nav = screen.getByRole('navigation', { name: 'Learner progress through the IEP steps' })
    expect(nav.querySelectorAll('ol > li')).toHaveLength(5)
    const current = screen.getByRole('link', { current: 'step' })
    expect(current).toHaveAttribute('href', '/learners/5?tab=findings')
    expect(current).toHaveTextContent('Findings')
    expect(current).toHaveTextContent('Needs your check')  // state in words, not colour alone
    expect(screen.getByRole('link', { name: 'Continue: Findings' })).toHaveAttribute('href', '/learners/5?tab=findings')
    expect(screen.getByText('Findings are ready to check')).toBeInTheDocument()
    // Phones show icons only, so one line names the step and its state.
    expect(screen.getByText('Step 2 of 5 · Findings').closest('p')).toHaveTextContent('Step 2 of 5 · Findings · needs your check')
    expect(screen.getByRole('link', { name: /^Goals/ })).toHaveAttribute('href', '/learners/5?tab=goals')
  })

  it('celebrates when every step is done', () => {
    const done = STEPS.map((s) => ({ ...s, state: 'done' }))
    render(<MemoryRouter><StepTracker current={null} linkFor={linkFor} steps={done} /></MemoryRouter>)
    expect(screen.getByText(/All steps are done/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { current: 'step' })).not.toBeInTheDocument()
  })
})
