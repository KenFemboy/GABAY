import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { addAssignment, createLearner } from '../../api/learnersApi'
import { renderWithAuth, USERS } from '../../test/renderWithAuth'
import NewLearnerPage from './NewLearnerPage'

vi.mock('../../api/learnersApi', () => ({ createLearner: vi.fn(), addAssignment: vi.fn() }))
vi.mock('../../api/schoolYearApi', () => ({ listSchoolYears: () => Promise.resolve({ data: { current: '2026-2027' } }) }))
vi.mock('../../api/usersApi', () => ({ listTeachers: () => Promise.resolve({ data: [{ id: 7, name: 'Jo Cruz' }, { id: 8, name: 'Ana Lim' }] }) }))

function Landed() {
  const { pathname, state } = useLocation()
  return <p>{`at ${pathname}: ${state.message} ${state.warning ?? ''}`}</p>
}
const open = () => renderWithAuth(<NewLearnerPage />, {
  user: USERS.coordinator, route: '/learners/new', path: '/learners/new', extraRoutes: <Route element={<Landed />} path="/learners/:id" />,
})
const addTeacher = async (user, name) => {
  await screen.findByRole('option', { name })
  await user.selectOptions(screen.getByLabelText("Teachers who will log this learner's week"), name)
  await user.click(screen.getByRole('button', { name: 'Add' }))
}

describe('NewLearnerPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('saves the learner with the chosen teachers', async () => {
    const user = userEvent.setup()
    createLearner.mockResolvedValue({ data: { id: 31, full_name: 'Ana Reyes' } })
    addAssignment.mockImplementation((_, { user_id: id }) => (id === 8 ? Promise.reject(new Error('gone')) : Promise.resolve({})))
    open()
    await user.type(screen.getByLabelText('First name'), 'Ana')
    await addTeacher(user, 'Jo Cruz')
    await addTeacher(user, 'Ana Lim')
    await user.click(screen.getByRole('button', { name: 'Remove Jo Cruz' }))
    await addTeacher(user, 'Jo Cruz')
    await user.click(screen.getByRole('button', { name: 'Save learner' }))
    expect(await screen.findByText(/^at \/learners\/31: Added Ana Reyes\. We couldn't add Ana Lim\./)).toBeInTheDocument()
    expect(createLearner).toHaveBeenCalledWith({ first_name: 'Ana', middle_name: null, school_year: '2026-2027' })
    expect(addAssignment.mock.calls).toEqual([[31, { user_id: 8 }], [31, { user_id: 7 }]])
  })

  it('says whose code it is, links to them and counts what is left to fix', async () => {
    const user = userEvent.setup()
    createLearner.mockRejectedValue({ response: { status: 409, data: { error: { code: 'learner_code_taken', message: 'A learner with this code already exists.', learner: { id: 5, name: 'Andrea Mendoza' } } } } })
    open()
    const code = screen.getByLabelText('Learner code')
    await user.type(code, '0139')
    await user.click(screen.getByRole('button', { name: 'Save learner' }))
    expect(await screen.findByText(/Code 0139 already belongs to Andrea Mendoza\./)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open their profile' })).toHaveAttribute('href', '/learners/5')
    expect(screen.getByText('1 thing to fix before saving')).toBeInTheDocument()
    expect(code).toHaveAccessibleDescription(/already belongs to/)
    await waitFor(() => expect(code).toHaveFocus())
    await user.type(code, '1')
    expect(screen.queryByText(/thing to fix/)).not.toBeInTheDocument()
  })
})
