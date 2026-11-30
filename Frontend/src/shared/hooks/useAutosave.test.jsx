import { act, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import SaveIndicator from '../components/SaveIndicator'
import { ToastProvider } from '../toast/ToastProvider'
import useToast from '../toast/useToast'
import useAutosave from './useAutosave'

function Editor({ save, initial = 'start' }) {
  const [text, setText] = useState(initial)
  const autosave = useAutosave({ text }, save, { delay: 800 })
  return (
    <>
      <input aria-label="Text" onChange={(e) => setText(e.target.value)} value={text} />
      <SaveIndicator {...autosave} onRetry={autosave.flush} />
    </>
  )
}

describe('useAutosave + SaveIndicator', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  const type = (value) => act(() => {
    const input = screen.getByLabelText('Text')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })

  it('does not save on load, saves once after typing stops, and shows the result', async () => {
    const save = vi.fn().mockResolvedValue()
    render(<Editor save={save} />)
    await act(() => vi.advanceTimersByTimeAsync(2000))
    expect(save).not.toHaveBeenCalled()

    type('start a')
    type('start ab')
    expect(screen.getByText('Changes not saved yet…')).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(900))
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith({ text: 'start ab' })
    expect(screen.getByText(/Saved/)).toBeInTheDocument()
  })

  it('reports a failed save and retries', async () => {
    const save = vi.fn().mockRejectedValueOnce({ response: { data: { error: { message: 'Server down.' } } } }).mockResolvedValue()
    render(<Editor save={save} />)
    type('changed')
    await act(() => vi.advanceTimersByTimeAsync(900))
    expect(screen.getByText(/Not saved\. Server down\./)).toBeInTheDocument()
    await act(async () => { screen.getByRole('button', { name: 'Retry' }).click() })
    expect(save).toHaveBeenCalledTimes(2)
    expect(screen.getByText(/Saved/)).toBeInTheDocument()
  })
})

function ToastButton({ onUndo }) {
  const toast = useToast()
  return <button onClick={() => toast.show({ message: 'Goal removed.', actionLabel: 'Undo', onAction: onUndo })} type="button">Remove</button>
}

describe('Undo toast', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('offers Undo for 10 seconds, then disappears', async () => {
    const onUndo = vi.fn()
    render(<ToastProvider><ToastButton onUndo={onUndo} /></ToastProvider>)
    act(() => screen.getByRole('button', { name: 'Remove' }).click())
    expect(screen.getByText('Goal removed.')).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(9000))
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(1500))
    expect(screen.queryByText('Goal removed.')).not.toBeInTheDocument()
    expect(onUndo).not.toHaveBeenCalled()
  })

  it('runs the undo action', async () => {
    const onUndo = vi.fn()
    render(<ToastProvider><ToastButton onUndo={onUndo} /></ToastProvider>)
    act(() => screen.getByRole('button', { name: 'Remove' }).click())
    await act(async () => screen.getByRole('button', { name: 'Undo' }).click())
    expect(onUndo).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Goal removed.')).not.toBeInTheDocument()
  })
})
