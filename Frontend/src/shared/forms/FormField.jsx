export default function FormField({ label, htmlFor, error, hint, children }) {
  return (
    <div>
      <label className="block text-sm font-medium text-body2" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-muted">{hint}</p>}
      {error && <p className="mt-1 text-sm text-danger-text" id={`${htmlFor}-error`}>{error}</p>}
    </div>
  )
}
