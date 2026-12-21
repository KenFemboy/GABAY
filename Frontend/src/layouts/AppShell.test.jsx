import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { listLearners } from '../api/learnersApi'
import { draftKey } from '../features/quicklog/drafts'
import { renderWithAuth, USERS } from '../test/renderWithAuth'
import AppShell from './AppShell'

vi.mock('../api/learnersApi', () => ({ listLearners: vi.fn() }))
vi.mock('../api/notificationsApi', () => ({ getNotifications: vi.fn(() => Promise.resolve({ data: { items: [], total: 0, unread: 0 } })), markNotificationsRead: vi.fn() }))
vi.mock('../api/systemApi', () => ({ getHealth: vi.fn(() => Promise.resolve({ data: { status: 'ok' } })) }))

const MIGUEL = { id: 7, full_name: 'Miguel Santos', learner_code: 'L-0142', grade_level: '2', section: 'Sampaguita', status: 'active' }
const MIA = { id: 9, full_name: 'Mia Mendoza', learner_code: 'L-0150', grade_level: 'K', section: '', status: 'transferred' }

const show = (user = USERS.coordinator) => renderWithAuth(<AppShell />, {
  user, path: '/', extraRoutes: <Route element={<p>Learner page</p>} path="/learners/:learnerId" />,
})
const box = () => screen.getByRole('combobox', { name: 'Search a learner by name or code' })

describe('AppShell learner search', () => {
  beforeEach(() => {
    listLearners.mockReset()
    listLearners.mockResolvedValue({ data: { items: [MIGUEL, MIA], total: 8 } })
  })

  it('finds learners and opens one with the keyboard', async () => {
    const user = userEvent.setup()
    show()
    await user.type(box(), 'mi')
    const list = await screen.findByRole('listbox', { name: 'Learners found' })
    expect(listLearners).toHaveBeenCalledTimes(1)
    expect(listLearners).toHaveBeenCalledWith({ search: 'mi', limit: 6 })
    const [first, second] = within(list).getAllByRole('option')
    expect(first).toHaveTextContent('Grade 2 · Sampaguita · Code L-0142')
    expect(second).toHaveTextContent('Kindergarten · Code L-0150 · Transferred')
    expect(screen.getByRole('status')).toHaveTextContent('8 learners found')
    expect(screen.getByText(/^6 more\./)).toBeInTheDocument()
    expect(box()).toHaveAttribute('aria-activedescendant', first.id)

    await user.keyboard('{ArrowDown}')
    expect(box()).toHaveAttribute('aria-activedescendant', second.id)
    expect(second).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{ArrowDown}') // wraps around
    expect(box()).toHaveAttribute('aria-activedescendant', first.id)
    await user.keyboard('{ArrowUp}{Enter}')
    expect(await screen.findByText('Learner page')).toBeInTheDocument()
  })

  it('closes with Esc, says when nothing matches, and reports errors', async () => {
    const user = userEvent.setup()
    show()
    await user.type(box(), 'mi')
    await screen.findByRole('listbox')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(box()).toHaveValue('mi')
    expect(box()).toHaveAttribute('aria-expanded', 'false')
    await user.keyboard('{Escape}')
    expect(box()).toHaveValue('')

    listLearners.mockResolvedValueOnce({ data: { items: [], total: 0 } })
    await user.type(box(), 'zz')
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('No learner matches “zz”.'))
    await user.keyboard('{Enter}') // nothing to open
    expect(screen.queryByText('Learner page')).not.toBeInTheDocument()

    listLearners.mockRejectedValueOnce({ response: { data: { error: { message: 'Server unavailable.' } } } })
    await user.type(box(), 'z')
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Server unavailable.'))
  })

  it('never opens a result that belongs to earlier words', async () => {
    const user = userEvent.setup()
    show()
    await user.type(box(), 'mi')
    await screen.findByRole('listbox')
    listLearners.mockReturnValueOnce(new Promise(() => {}))
    await user.type(box(), 'x{Enter}')
    expect(screen.getByRole('status')).toHaveTextContent('Searching…')
    expect(screen.queryByText('Learner page')).not.toBeInTheDocument()
  })

  it('opens with Ctrl+K or ⌘K, but not while the user types in another field', async () => {
    show()
    expect(box()).not.toHaveFocus()
    expect(fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true })).toBe(false) // default prevented
    expect(box()).toHaveFocus()
    box().blur()
    fireEvent.keyDown(document.body, { key: 'K', metaKey: true })
    expect(box()).toHaveFocus()

    for (const tag of ['input', 'textarea', 'select']) {
      const field = document.body.appendChild(document.createElement(tag))
      field.focus()
      expect(fireEvent.keyDown(field, { key: 'k', ctrlKey: true })).toBe(true)
      expect(field).toHaveFocus()
      field.remove()
    }
    fireEvent.keyDown(document.body, { key: 'k' })
    expect(box()).not.toHaveFocus()

    const dialog = document.body.appendChild(document.createElement('div'))
    dialog.setAttribute('aria-modal', 'true')
    fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true })
    expect(box()).not.toHaveFocus()
    dialog.remove()
  })

  it('is not shown to the Administrator, who cannot open learners', () => {
    show(USERS.admin)
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })
})

describe('AppShell sign-out with unsaved logs', () => {
  const me = USERS.teacher
  const signOut = async (user) => user.click(screen.getByRole('button', { name: 'Sign out' }))
  const drafts = () => Object.keys(localStorage).filter((key) => key.startsWith(`gabay.quicklog.${me.id}.`))

  beforeEach(() => {
    localStorage.setItem(draftKey(me.id, 7), JSON.stringify({ text: 'Counted to 10' }))
    localStorage.setItem(draftKey(me.id, 9), JSON.stringify({ text: 'Read a short story' }))
    localStorage.setItem(draftKey(USERS.coordinator.id, 7), JSON.stringify({ text: 'Someone else' }))
  })
  afterEach(() => localStorage.clear())

  it('asks first, with Delete as the default, and deletes only this user\'s logs', async () => {
    const user = userEvent.setup()
    const { auth } = show(me)
    await signOut(user)
    const dialog = await screen.findByRole('alertdialog', { name: 'Keep 2 unsaved logs on this device?' })
    expect(dialog).toHaveTextContent('Choose Delete on a shared phone.')
    expect(within(dialog).getByRole('button', { name: 'Delete' })).toHaveFocus()
    expect(auth.logout).not.toHaveBeenCalled()

    await user.keyboard('{Enter}')
    await waitFor(() => expect(auth.logout).toHaveBeenCalledTimes(1))
    expect(drafts()).toEqual([])
    expect(localStorage.getItem(draftKey(USERS.coordinator.id, 7))).not.toBeNull()
  })

  it('keeps the logs when asked to', async () => {
    const user = userEvent.setup()
    const { auth } = show(me)
    await signOut(user)
    await user.click(await screen.findByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(auth.logout).toHaveBeenCalledTimes(1))
    expect(drafts()).toHaveLength(2)
  })

  it('stays signed in after Esc', async () => {
    const user = userEvent.setup()
    const { auth } = show(me)
    await signOut(user)
    await screen.findByRole('alertdialog')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(auth.logout).not.toHaveBeenCalled()
    expect(drafts()).toHaveLength(2)
  })

  it('signs out straight away when there is nothing unsaved', async () => {
    localStorage.clear()
    const user = userEvent.setup()
    const { auth } = show(me)
    await signOut(user)
    await waitFor(() => expect(auth.logout).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })
})

describe('AppShell panels', () => {
  it('opens Help outside the sidebar, so the page cannot cover it', async () => {
    const user = userEvent.setup()
    show()
    await user.click(screen.getByRole('button', { name: 'Help' }))
    const panel = screen.getByRole('dialog', { name: 'Help' })
    expect(panel.closest('aside')).toBeNull()
    await user.click(within(panel).getByRole('button', { name: 'Close help' }))
    expect(screen.queryByRole('dialog', { name: 'Help' })).not.toBeInTheDocument()
  })
})
