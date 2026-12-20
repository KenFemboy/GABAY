const TONES = {
  error: 'border-danger/30 bg-danger-tint text-danger-text',
  info: 'border-amber-border bg-amber-wash text-amber-text',
  success: 'border-primary/30 bg-primary-tint text-primary-dark',
}

export default function Alert({ tone = 'error', children }) {
  return (
    <div className={`rounded-lg border px-4 py-3 text-sm ${TONES[tone]}`} role={tone === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  )
}
