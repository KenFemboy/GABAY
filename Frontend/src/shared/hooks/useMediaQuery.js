import { useCallback, useSyncExternalStore } from 'react'

/** true while the CSS media query matches. For drawings that must change shape; use Tailwind classes for layout. */
export default function useMediaQuery(query) {
  const subscribe = useCallback((notify) => {
    const list = window.matchMedia?.(query)
    list?.addEventListener('change', notify)
    return () => list?.removeEventListener('change', notify)
  }, [query])
  return useSyncExternalStore(subscribe, () => window.matchMedia?.(query).matches ?? false)
}
