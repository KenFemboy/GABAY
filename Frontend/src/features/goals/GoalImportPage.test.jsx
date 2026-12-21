import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { downloadGoalTemplate, importGoals, previewGoalImport } from '../../api/goalsApi'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import GoalImportPage from './GoalImportPage'

vi.mock('../../api/goalsApi', () => ({ downloadGoalTemplate: vi.fn(), importGoals: vi.fn(), previewGoalImport: vi.fn() }))

const row = (n, overrides = {}) => ({
  row: n, statement: `Given ${n} subtraction facts, the learner will write the answers, with 80% accuracy, by March.`,
  area: 'Mathematics', skill: 'Addition and subtraction', measurement_method: 'percent_accuracy', target_value: 80,
  target_unit: 'percent', grade_band: 'K-3', errors: [], ...overrides,
})
const PREVIEW = {
  rows: [
    row(2),
    row(3, { statement: null, area: 'Science', skill: 'Plants', errors: ['Unknown area “Science”.', 'Missing: condition.'] }),
    row(4, { errors: ['Already in the goal bank (MA-004).'] }),
  ],
  ready: 1, with_problems: 2, limit: 500,
}

function GoalsProbe() {
  const { state } = useLocation()
  return <p>{`Goal bank, imported ${state?.imported}`}</p>
}
const open = () => renderWithAuth(<GoalImportPage />, {
  user: USERS.coordinator, route: '/goals/import', path: '/goals/import', extraRoutes: <Route element={<GoalsProbe />} path="/goals" />,
})
const csv = () => new File(['area,skill\n'], 'goals.csv', { type: 'text/csv' })

describe('GoalImportPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    previewGoalImport.mockResolvedValue({ data: PREVIEW })
  })

  it('offers the template and explains each column', async () => {
    const user = userEvent.setup()
    open()
    await user.click(screen.getByRole('button', { name: 'Download the template' }))
    expect(downloadGoalTemplate).toHaveBeenCalled()
    await user.click(screen.getByText('What goes in each column'))
    expect(screen.getByText('time_frame')).toBeVisible()
    expect(screen.getByText('K-3, 4-6, 7-10, 11-12 or any. Empty means any.')).toBeVisible()
    expect(screen.queryByRole('button', { name: /^Import/ })).not.toBeInTheDocument() // nothing to import before a file
  })

  it('shows every row with what is wrong, then imports the good rows after asking', async () => {
    const user = userEvent.setup()
    open()
    const file = csv()
    await user.upload(screen.getByLabelText('CSV file'), file)
    expect(previewGoalImport).toHaveBeenCalledWith(file)
    expect(await screen.findByText('goals.csv: 1 goal is ready to import.')).toBeInTheDocument()
    expect(screen.getByText('2 rows have problems and will be left out.')).toBeInTheDocument()

    const table = screen.getByRole('table', { name: 'Rows in the file' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(3)
    expect(within(rows[0]).getByText('Ready')).toBeInTheDocument()
    expect(within(rows[0]).getByText('Mathematics · Addition and subtraction · 80% (Percent accuracy) · K–3')).toBeInTheDocument()
    expect(within(rows[1]).getByText('Left out')).toBeInTheDocument()
    expect(within(rows[1]).getByText('No goal sentence yet: a part is missing.')).toBeInTheDocument()
    expect(within(rows[1]).getByText('Unknown area “Science”.')).toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: 'Show only rows with problems' }))
    expect(within(table).getAllByRole('row')).toHaveLength(3) // header + 2 rows with problems
    expect(within(table).getByRole('rowheader', { name: '4' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Import 1 goal' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Import 1 goal?' })
    expect(dialog).toHaveTextContent('Nobody can use them in an IEP until a Coordinator activates them.')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(importGoals).not.toHaveBeenCalled()

    importGoals.mockResolvedValue({ data: { imported: 1, skipped: 2, codes: ['MA-005'] } })
    await user.click(screen.getByRole('button', { name: 'Import 1 goal' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Import' }))
    expect(importGoals).toHaveBeenCalledWith(file)
    expect(await screen.findByText('Goal bank, imported 1')).toBeInTheDocument()
  })

  it('says what is wrong with the whole file, and imports nothing when no row is ready', async () => {
    const user = userEvent.setup()
    previewGoalImport.mockRejectedValueOnce({ response: { data: { error: { message: 'The file needs these columns: grades. Start from the template.' } } } })
    open()
    await user.upload(screen.getByLabelText('CSV file'), csv())
    expect(await screen.findByText('The file needs these columns: grades. Start from the template.')).toBeInTheDocument()

    previewGoalImport.mockResolvedValueOnce({ data: { ...PREVIEW, rows: PREVIEW.rows.slice(1), ready: 0 } })
    await user.upload(screen.getByLabelText('CSV file'), csv())
    expect(await screen.findByText('goals.csv: 0 goals are ready to import.')).toBeInTheDocument()
    expect(screen.queryByText(/needs these columns/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Import 0 goals' })).toBeDisabled()
  })
})
