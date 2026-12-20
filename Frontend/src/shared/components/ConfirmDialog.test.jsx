import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import ConfirmDialog from './ConfirmDialog'

function Page({ onConfirm }) {
  const [asking, setAsking] = useState(false)
  return (
    <>
      <button onClick={() => setAsking(true)} type="button">Discard draft</button>
      {asking && (
        <ConfirmDialog confirmLabel="Discard" danger onCancel={() => setAsking(false)} onConfirm={onConfirm} title="Discard this draft?">
          It cannot be brought back.
        </ConfirmDialog>
      )}
    </>
  )
}

describe('ConfirmDialog', () => {
  it('says what it asks, starts on Cancel and keeps focus inside', async () => {
    render(<Page />)
    await userEvent.click(screen.getByRole('button', { name: 'Discard draft' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Discard this draft?' })
    expect(dialog).toHaveAccessibleDescription('It cannot be brought back.')
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Discard' })).toHaveFocus()
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    await userEvent.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'Discard' })).toHaveFocus()
  })

  it('cancels with Esc and gives focus back', async () => {
    const onConfirm = vi.fn()
    render(<Page onConfirm={onConfirm} />)
    await userEvent.click(screen.getByRole('button', { name: 'Discard draft' }))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Discard draft' })).toHaveFocus()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('confirms', async () => {
    const onConfirm = vi.fn()
    render(<Page onConfirm={onConfirm} />)
    await userEvent.click(screen.getByRole('button', { name: 'Discard draft' }))
    await userEvent.click(screen.getByRole('button', { name: 'Discard' }))
    expect(onConfirm).toHaveBeenCalledOnce()
  })
})
