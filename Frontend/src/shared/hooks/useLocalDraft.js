import { useCallback, useRef, useState } from 'react'

import { readDraft, removeDraft, writeDraft } from '../utils/localDraft'

/**
 * Form state that survives a reload, a closed tab or a lost connection: every change is written
 * to localStorage right away, under `key`.
 *   prepare(draft) – turn a stored draft (or null) into the starting value
 *   isEmpty(value) – nothing worth keeping; the stored draft is removed
 * Returns { value, update, reset, restored, stored }. `reset(next)` is the only thing that drops
 * a draft with content: call it after a successful save.
 */
export default function useLocalDraft(key, { prepare, isEmpty }) {
  const [start] = useState(() => {
    const draft = readDraft(key)
    return { value: prepare(draft), restored: Boolean(draft) }
  })
  const [value, setValue] = useState(start.value)
  const [restored, setRestored] = useState(start.restored)
  const [stored, setStored] = useState(start.restored)
  // The save runs in several steps, so each step needs the newest value, not the rendered one.
  const latest = useRef(start.value)

  const update = useCallback((change) => {
    const next = typeof change === 'function' ? change(latest.current) : { ...latest.current, ...change }
    latest.current = next
    setValue(next)
    if (isEmpty(next)) {
      removeDraft(key)
      setStored(false)
    } else setStored(writeDraft(key, next))
    return next
  }, [key, isEmpty])

  const reset = useCallback((next) => {
    latest.current = next
    removeDraft(key)
    setValue(next)
    setRestored(false)
    setStored(false)
  }, [key])

  return { value, update, reset, restored, stored }
}
