import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Save `value` a moment after it stops changing (Stage 16: no Save buttons).
 * Returns { status: 'idle' | 'saving' | 'saved' | 'error', savedAt, error, pending, flush }.
 * `flush()` saves right away (e.g. before finalizing) and resolves when done.
 * `enabled: false` pauses saving (read-only screens).
 */
export default function useAutosave(value, save, { delay = 800, enabled = true } = {}) {
  const serialized = JSON.stringify(value ?? null)
  const [savedSnapshot, setSavedSnapshot] = useState(serialized)
  // Data that arrives after the first render (loaded from the server) is the starting
  // point, not a change to save.
  if (savedSnapshot === 'null' && serialized !== 'null') setSavedSnapshot(serialized)
  const [state, setState] = useState({ status: 'idle', savedAt: null, error: null })
  const saveRef = useRef(save)
  useEffect(() => { saveRef.current = save })

  const run = useCallback(async (snapshot) => {
    setState((s) => ({ ...s, status: 'saving', error: null }))
    try {
      await saveRef.current(JSON.parse(snapshot))
      setSavedSnapshot(snapshot)
      setState({ status: 'saved', savedAt: new Date(), error: null })
      return true
    } catch (error) {
      setState((s) => ({ ...s, status: 'error', error }))
      return false
    }
  }, [])

  useEffect(() => {
    if (!enabled || serialized === savedSnapshot) return undefined
    const timer = setTimeout(() => { run(serialized) }, delay)
    return () => clearTimeout(timer)
  }, [serialized, savedSnapshot, delay, enabled, run])

  const pending = serialized !== savedSnapshot
  const flush = useCallback(() => (pending ? run(serialized) : Promise.resolve(true)), [pending, run, serialized])

  return { ...state, pending, flush }
}
