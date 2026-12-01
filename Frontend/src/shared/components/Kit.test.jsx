import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import FocusLayout from '../../layouts/FocusLayout'
import { USERS } from '../../test/renderWithAuth'
import Button from './Button'
import MobileBottomNav from './MobileBottomNav'
import Sidebar from './Sidebar'
import StatusPill from './StatusPill'

const inRouter = (ui, route = '/') => render(<MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>)

describe('Button', () => {
  it('renders a real button or a link with the chosen look', async () => {
    const onClick = vi.fn()
    inRouter(<><Button onClick={onClick}>Save</Button><Button to="/learners" variant="secondary">Learners</Button></>)
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button).toHaveAttribute('type', 'button')
    expect(button.className).toContain('bg-primary')
    expect(button.className).toContain('min-h-12')  // 48px on phones
    await userEvent.click(button)
    expect(onClick).toHaveBeenCalled()
    expect(screen.getByRole('link', { name: 'Learners' })).toHaveAttribute('href', '/learners')
  })
})

describe('StatusPill', () => {
  it('shows plain words for each status, never technical terms', () => {
    inRouter(<>
      <StatusPill variant="reading" /><StatusPill variant="check" /><StatusPill variant="done" />
      <StatusPill variant="failed" /><StatusPill variant="strong" /><StatusPill variant="possible" />
    </>)
    for (const word of ['Reading…', 'Needs your check', 'Done', "Couldn't read this file. Try again.", 'Strong match', 'Possible match']) {
      expect(screen.getByText(word)).toBeInTheDocument()
    }
    expect(document.body.textContent).not.toMatch(/OCR|embedding|similarity|vector/i)
  })
})

describe('Sidebar and bottom nav', () => {
  it('shows only the modules the role can use, marks the current page, and toggles on phones', async () => {
    inRouter(<Sidebar onSignOut={vi.fn()} user={USERS.teacher} />, '/learners')
    const nav = screen.getByRole('navigation', { name: 'Main' })
    const links = within(nav).getAllByRole('link').map((a) => a.textContent)
    expect(links).toContain('Learners')
    expect(links).not.toContain('Users')
    expect(links).not.toContain('Audit log')
    expect(within(nav).getByRole('link', { name: 'Learners' })).toHaveAttribute('aria-current', 'page')
    const menu = screen.getByRole('button', { name: 'Open menu' })
    expect(menu).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(menu)
    expect(screen.getByRole('button', { name: 'Close menu' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Tess Teacher')).toBeInTheDocument()
  })

  it('gives the Admin admin shortcuts at the bottom on phones', () => {
    inRouter(<MobileBottomNav role={USERS.admin.role} />)
    const nav = screen.getByRole('navigation', { name: 'Shortcuts' })
    expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual(['Home', 'Users', 'System health'])
  })
})

describe('FocusLayout', () => {
  it('has a back link, a title and a sticky action bar', () => {
    inRouter(<FocusLayout actions={<Button>Approve findings</Button>} backTo="/learners/5" subtitle="Report 1" title="Check what GABAY found"><p>body</p></FocusLayout>)
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/learners/5')
    expect(screen.getByRole('heading', { level: 1, name: 'Check what GABAY found' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Approve findings' })).toBeInTheDocument()
  })
})
