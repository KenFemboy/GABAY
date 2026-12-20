import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createAssessment, uploadDocument, uploadPages } from '../../api/assessmentApi'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import AddReportPage from './AddReportPage'
import { addFiles, movePage, pageProgress } from './pages'

vi.mock('../../api/learnersApi', () => ({ getLearner: () => Promise.resolve({ data: { id: 5, full_name: 'Andrea Mendoza' } }) }))
vi.mock('../../api/assessmentApi', () => ({ createAssessment: vi.fn(), uploadDocument: vi.fn(), uploadPages: vi.fn() }))

const file = (name, size = 1000) => Object.defineProperty(new File(['x'], name), 'size', { value: size })

function Landed() {
  const { search, state } = useLocation()
  return <p>{`landed ${search} ${state.message}`}</p>
}
const open = async () => {
  renderWithAuth(<AddReportPage />, {
    user: USERS.coordinator, route: '/learners/5/reports/new', path: '/learners/:learnerId/reports/new',
    extraRoutes: <Route element={<Landed />} path="/learners/:learnerId" />,
  })
  await screen.findByRole('heading', { name: 'Add a report for Andrea Mendoza' })
}
const fill = async (user) => {
  await user.click(screen.getByRole('radio', { name: /Informal/ }))
  await user.type(screen.getByLabelText('Assessed by'), 'Jo Cruz')
}
const choose = (...files) => fireEvent.change(screen.getByTestId('pages-files'), { target: { files } })
const save = (user) => user.click(screen.getByRole('button', { name: 'Save and start reading' }))

describe('AddReportPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    URL.createObjectURL = vi.fn(() => 'blob:photo')
    URL.revokeObjectURL = vi.fn()
    createAssessment.mockResolvedValue({ data: { id: 77 } })
    uploadDocument.mockResolvedValue({ data: {} })
    uploadPages.mockResolvedValue({ data: {} })
  })

  it('sends the photos in the order on the screen', async () => {
    const user = userEvent.setup()
    await open()
    await fill(user)
    const [a, b, c] = ['a.jpg', 'b.jpg', 'c.png'].map((n) => file(n))
    choose(a, b)
    fireEvent.change(screen.getByTestId('pages-camera'), { target: { files: [c] } })
    await user.click(screen.getByRole('button', { name: 'Move page 3 up' }))
    expect(screen.getByText('Page 3 is now page 2.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Move page 2 up' })).toHaveFocus())
    await user.click(screen.getByRole('button', { name: 'Move page 2 up' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Move page 1 down' })).toHaveFocus()) // "up" is off at the top
    await user.click(screen.getByRole('button', { name: 'Remove page 3' }))
    await save(user)
    expect(await screen.findByText(/landed \?tab=assessments Report uploaded/)).toBeInTheDocument()
    expect(createAssessment).toHaveBeenCalledWith(expect.objectContaining({ learner_id: 5, assessment_type: 'informal', assessor: 'Jo Cruz', notes: null }))
    expect(uploadPages).toHaveBeenCalledWith(77, [c, a], expect.any(Function))
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(3)
  })

  it('starts with today in the Philippines, also before 8:00 in the morning', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T23:30:00Z') }) // 7:30 on December 21
    const zone = vi.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(-480)
    try {
      await open()
      expect(screen.getByLabelText('Date of the report')).toHaveValue('2026-12-21')
      expect(screen.getByLabelText('Date of the report')).toHaveAttribute('max', '2026-12-21')
    } finally {
      zone.mockRestore()
      vi.useRealTimers()
    }
  })

  it('never makes a second report when the upload has to be tried again', async () => {
    const user = userEvent.setup()
    uploadDocument.mockRejectedValueOnce({ request: {} })
    await open()
    await fill(user)
    choose(file('report.pdf'))
    await save(user)
    expect(await screen.findByText(/The details are saved, but the pages were not uploaded\./)).toBeInTheDocument()
    expect(screen.getByLabelText('Assessed by')).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Upload the pages again' }))
    expect(await screen.findByText(/landed/)).toBeInTheDocument()
    expect(createAssessment).toHaveBeenCalledTimes(1)
    expect(uploadDocument).toHaveBeenCalledTimes(2)
  })

  it('saves nothing until every part is there', async () => {
    const user = userEvent.setup()
    await open()
    await save(user)
    expect(screen.getByText('Choose the kind of report.')).toBeInTheDocument()
    expect(screen.getByText('Enter who did the assessment.')).toBeInTheDocument()
    expect(screen.getByText('Add at least one page.')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Informal/ })).toHaveFocus()
    expect(createAssessment).not.toHaveBeenCalled()
  })

  it('drops files on the box and shows progress for every page', async () => {
    const user = userEvent.setup()
    let report
    uploadPages.mockImplementation((_, __, onProgress) => { report = onProgress; return new Promise(() => {}) })
    await open()
    await fill(user)
    fireEvent.drop(screen.getByText('Drag files here'), { dataTransfer: { types: ['Files'], files: [file('a.jpg', 3000), file('b.jpg', 1000)] } })
    await save(user)
    await waitFor(() => expect(uploadPages).toHaveBeenCalled())
    report(60) // 2400 of 4000 bytes: 80% of page 1, nothing of page 2
    expect(await screen.findByText('80%')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Upload of page 2' })).toHaveAttribute('aria-valuenow', '0')
    report(100)
    expect(await screen.findAllByText('Uploaded')).toHaveLength(2)
  })
})

describe('pages', () => {
  beforeEach(() => { URL.createObjectURL = () => 'blob:photo' })

  it('leaves out files that cannot be used and says why', () => {
    const { pages } = addFiles([], [file('a.jpg')])
    expect(addFiles(pages, [file('notes.docx'), file('b.png')])).toMatchObject({ pages: [{}, {}], error: { key: 'pages.error.type', vars: { name: 'notes.docx' } } })
    expect(addFiles(pages, [file('big.jpg', 16 * 1024 * 1024)]).error.key).toBe('pages.error.size')
    expect(addFiles(pages, [file('empty.jpg', 0)]).error.key).toBe('pages.error.empty')
    expect(addFiles(pages, [file('report.pdf')])).toMatchObject({ pages, error: { key: 'pages.error.pdfAlone' } })
    expect(addFiles(pages, Array.from({ length: 30 }, (_, i) => file(`${i}.jpg`))).error.key).toBe('pages.error.tooMany')
  })

  it('moves a page and works out its share of the upload', () => {
    expect(movePage(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
    expect(movePage(['a', 'b'], 1, 2)).toEqual(['a', 'b'])
    const pages = [{ file: { size: 100 } }, { file: { size: 300 } }]
    expect([pageProgress(pages, 0, 50), pageProgress(pages, 1, 50)]).toEqual([100, 33])
  })
})
