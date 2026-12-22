import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import StepTracker from './StepTracker'

const STEPS = [
  { key: 'report', state: 'done', detail: '1 report(s) read' },
  { key: 'findings', state: 'needs_check', detail: 'Findings are ready to check' },
  { key: 'goals', state: 'not_started', detail: 'Waiting for approved findings' },
  { key: 'iep', state: 'not_started', detail: 'No IEP for this school year' },
  { key: 'tracking', state: 'not_started', detail: 'Starts when the IEP is finalized' },
]
const linkFor = (key) => `/learners/5?tab=${key}`

const CHECK = { to: '/learners/5/assessments/9/check', label: 'Check findings' }

describe('StepTracker', () => {
  it('shows the five steps, marks the current one and offers the next action', () => {
    render(<MemoryRouter><StepTracker action={CHECK} current="findings" linkFor={linkFor} steps={STEPS} /></MemoryRouter>)
    const nav = screen.getByRole('navigation', { name: 'Learner progress through the IEP steps' })
    expect(nav.querySelectorAll('ol > li')).toHaveLength(5)
    const current = screen.getByRole('link', { current: 'step' })
    expect(current).toHaveAttribute('href', '/learners/5?tab=findings')
    expect(current).toHaveTextContent('Findings')
    expect(current).toHaveTextContent('Needs your check')  // state in words, not colour alone
    // The button goes straight to the work, not to the tab that may already be open (D-009).
    expect(screen.getByRole('link', { name: 'Check findings' })).toHaveAttribute('href', '/learners/5/assessments/9/check')
    expect(screen.getByText('Findings are ready to check')).toBeInTheDocument()
    // Phones show icons only, so one line names the step and its state.
    expect(screen.getByText('Step 2 of 5 · Findings').closest('p')).toHaveTextContent('Step 2 of 5 · Findings · needs your check')
    expect(screen.getByRole('link', { name: /^Goals/ })).toHaveAttribute('href', '/learners/5?tab=goals')
  })

  it('shows no button when the next step is someone else\'s', () => {
    render(<MemoryRouter><StepTracker current="findings" linkFor={linkFor} steps={STEPS} /></MemoryRouter>)
    expect(screen.getByText('Findings are ready to check')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Check findings' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^Continue/ })).not.toBeInTheDocument()
    expect(screen.getAllByRole('link')).toHaveLength(5)  // only the five steps
  })

  it('tells the page which link was followed', () => {
    const onFollow = vi.fn()
    render(<MemoryRouter><StepTracker action={CHECK} current="findings" linkFor={linkFor} onFollow={onFollow} steps={STEPS} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('link', { name: /^IEP/ }))
    expect(onFollow).toHaveBeenLastCalledWith('/learners/5?tab=iep')
    fireEvent.click(screen.getByRole('link', { name: 'Check findings' }))
    expect(onFollow).toHaveBeenLastCalledWith('/learners/5/assessments/9/check')
  })

  it('celebrates when every step is done', () => {
    const done = STEPS.map((s) => ({ ...s, state: 'done' }))
    render(<MemoryRouter><StepTracker current={null} linkFor={linkFor} steps={done} /></MemoryRouter>)
    expect(screen.getByText(/All steps are done/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { current: 'step' })).not.toBeInTheDocument()
  })
})
