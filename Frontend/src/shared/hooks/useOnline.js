import { useSyncExternalStore } from 'react'

const subscribe = (notify) => {
  window.addEventListener('online', notify)
  window.addEventListener('offline', notify)
  return () => {
    window.removeEventListener('online', notify)
    window.removeEventListener('offline', notify)
  }
}

/** false while the browser knows it has no connection. */
export default function useOnline() {
  return useSyncExternalStore(subscribe, () => navigator.onLine)
}
