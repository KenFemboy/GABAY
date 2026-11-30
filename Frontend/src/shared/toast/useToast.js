import { useContext } from 'react'

import { ToastContext } from './context'

const NONE = { show: () => {}, dismiss: () => {} }

/** { show({ message, actionLabel?, onAction?, duration? }), dismiss() }. No-op outside the provider. */
export default function useToast() {
  return useContext(ToastContext) ?? NONE
}
