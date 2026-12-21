import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  createSchoolYear, getSystemHealth, listSchoolYears, makeCurrentSchoolYear, previewRollover, runRollover,
} from '../../api/schoolYearApi'
import { getAppSettings, updateAppSettings } from '../../api/settingsApi'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import HealthPage from './HealthPage'
import RolloverPage from './RolloverPage'
import SchoolYearPage from './SchoolYearPage'

vi.mock('../../api/schoolYearApi', () => ({
  listSchoolYears: vi.fn(), createSchoolYear: vi.fn(), updateSchoolYear: vi.fn(), makeCurrentSchoolYear: vi.fn(),
  previewRollover: vi.fn(), runRollover: vi.fn(), getSystemHealth: vi.fn(),
}))
vi.mock('../../api/settingsApi', () => ({ getAppSettings: vi.fn(), updateAppSettings: vi.fn() }))

const YEARS = {
  current: '2025-2026', is_set_up: true, items: [
    { id: 2, name: '2026-2027', start_date: '2026-06-01', end_date: '2027-05-31', is_current: false },
    { id: 1, name: '2025-2026', start_date: '2025-06-01', end_date: '2026-05-31', is_current: true },
  ],
}

beforeEach(() => {
  listSchoolYears.mockResolvedValue({ data: YEARS })
  getAppSettings.mockResolvedValue({ data: { goal_review_second_person: true } })
})
afterEach(() => vi.restoreAllMocks())

describe('SchoolYearPage', () => {
  it('lets the Administrator add the next year with dates filled in and make a year current', async () => {
    createSchoolYear.mockResolvedValue({ data: {} })
    makeCurrentSchoolYear.mockResolvedValue({ data: {} })
    renderWithAuth(<SchoolYearPage />, { user: USERS.admin })
    expect(await screen.findByText('2026-2027')).toBeInTheDocument()
    expect(screen.getByText('Current')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: '+ Add a school year' }))
    expect(screen.getByLabelText('School year')).toHaveValue('2027-2028')
    await userEvent.click(screen.getByRole('button', { name: 'Add a school year' }))
    await waitFor(() => expect(createSchoolYear).toHaveBeenCalledWith(
      { name: '2027-2028', start_date: '2027-06-01', end_date: '2028-05-31' }))

    await userEvent.click(screen.getByRole('button', { name: 'Make current' }))
    const ask = screen.getByRole('alertdialog', { name: 'Make 2026-2027 the current school year?' })
    expect(makeCurrentSchoolYear).not.toHaveBeenCalled()
    await userEvent.click(within(ask).getByRole('button', { name: 'Make current' }))
    await waitFor(() => expect(makeCurrentSchoolYear).toHaveBeenCalledWith(2))
    expect(screen.getByRole('link', { name: 'Start the new school year' })).toHaveAttribute('href', '/admin/school-year/rollover?to=2')
  })

  it('shows the Coordinator the years and the rollover link, without set-up buttons', async () => {
    renderWithAuth(<SchoolYearPage />, { user: USERS.coordinator })
    expect(await screen.findByText('2026-2027')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add a school year/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Make current' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start the new school year' })).toBeInTheDocument()
    expect(await screen.findByText(/A second Coordinator activates new goals: the person who wrote a goal/)).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('lets the Administrator turn off the second check of new goals, after asking', async () => {
    const user = userEvent.setup()
    updateAppSettings.mockResolvedValue({ data: { goal_review_second_person: false } })
    renderWithAuth(<SchoolYearPage />, { user: USERS.admin })
    const box = await screen.findByRole('checkbox', { name: 'A second Coordinator activates new goals' })
    expect(box).toBeChecked()
    expect(box).toHaveAccessibleDescription(/Turn this off only when the school has one Coordinator/)

    await user.click(box)
    const ask = screen.getByRole('alertdialog', { name: 'Turn off the second check?' })
    await user.click(within(ask).getByRole('button', { name: 'Cancel' }))
    expect(updateAppSettings).not.toHaveBeenCalled()
    expect(box).toBeChecked()

    await user.click(box)
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Turn it off' }))
    expect(updateAppSettings).toHaveBeenCalledWith({ goal_review_second_person: false })
    expect(await screen.findByText('Saved. Goals are now activated without a second check.')).toBeInTheDocument()
    expect(box).not.toBeChecked()

    updateAppSettings.mockResolvedValue({ data: { goal_review_second_person: true } })
    await user.click(box) // turning it back on needs no confirmation
    expect(updateAppSettings).toHaveBeenLastCalledWith({ goal_review_second_person: true })
    expect(await screen.findByText('Saved. A second Coordinator now activates new goals.')).toBeInTheDocument()
  })
})

describe('RolloverPage', () => {
  it('previews, lets the user adjust each learner, and confirms in one go', async () => {
    previewRollover.mockResolvedValue({ data: { from_year: '2025-2026', to_year: '2026-2027', learners: [
      { learner_id: 7, learner_code: 'L-7', full_name: 'Ana Abad', grade_level: '3', section: 'Rosal', proposed_grade: '4', teachers: ['Tess Teacher'] },
      { learner_id: 8, learner_code: 'L-8', full_name: 'Ben Bato', grade_level: '12', section: 'Ilang', proposed_grade: null, teachers: [] },
      { learner_id: 9, learner_code: 'L-9', full_name: 'Cy Cruz', grade_level: '5', section: 'Rosal', proposed_grade: '6', teachers: [] },
    ] } })
    runRollover.mockResolvedValue({ data: { from_year: '2025-2026', to_year: '2026-2027', moved: 1, graduated: 1, skipped: 1, assignments_copied: 1 } })
    renderWithAuth(<RolloverPage />, { user: USERS.coordinator, route: '/admin/school-year/rollover?to=2' })

    expect(await screen.findByText('Ana Abad')).toBeInTheDocument()
    expect(previewRollover).toHaveBeenCalledWith('2')
    expect(screen.getByLabelText('Grade in the new school year for Ben Bato')).toHaveValue('graduate')
    await userEvent.selectOptions(screen.getByLabelText('Grade in the new school year for Ana Abad'), '3')  // repeats
    await userEvent.click(screen.getByLabelText('Move Cy Cruz'))
    expect(screen.getByText('1 move up · 1 graduate · 1 stay')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Start 2026-2027' }))
    const ask = screen.getByRole('alertdialog', { name: 'Start 2026-2027?' })
    expect(ask).toHaveTextContent('1 learners move to 2026-2027 and 1 are marked as graduated.')
    await userEvent.click(within(ask).getByRole('button', { name: 'Start 2026-2027' }))
    await waitFor(() => expect(runRollover).toHaveBeenCalled())
    expect(runRollover.mock.calls[0]).toEqual(['2', { copy_assignments: true, items: [
      { learner_id: 7, include: true, graduate: false, new_grade: '3' },
      { learner_id: 8, include: true, graduate: true, new_grade: null },
      { learner_id: 9, include: false, graduate: false, new_grade: null },
    ] }])
    expect(await screen.findByRole('heading', { name: '2026-2027 has started' })).toBeInTheDocument()
  })
})

describe('HealthPage', () => {
  it('explains each check in plain words and links to the fix', async () => {
    getSystemHealth.mockResolvedValue({ data: {
      status: 'error', checked_at: '2026-11-30T08:00:00Z', version: '0.1.0',
      counts: { active_learners: 12, active_users_by_role: { teacher: 3 } },
      checks: [
        { key: 'database', status: 'ok', detail: 'ok', facts: {} },
        { key: 'worker', status: 'error', detail: 'stalled', facts: { waiting: 2, oldest_wait_minutes: 9 } },
        { key: 'school_year', status: 'warn', detail: 'not_set', facts: { guessed: '2026-2027' } },
      ],
    } })
    renderWithAuth(<HealthPage />, { user: USERS.admin })
    expect(await screen.findByText(/Something is not working/)).toBeInTheDocument()
    expect(screen.getByText(/2 reports have waited 9 minutes/)).toBeInTheDocument()
    const year = screen.getByRole('heading', { name: /School year/ }).closest('li')
    expect(within(year).getByRole('link', { name: 'Fix this' })).toHaveAttribute('href', '/admin/school-year')
    expect(screen.getByText('12 active learners')).toBeInTheDocument()
    expect(screen.queryByText(/OCR|worker/i)).not.toBeInTheDocument()
  })
})
