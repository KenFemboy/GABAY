// Shared control styles on the design tokens (index.css @theme). 16 px inputs stop phone
// browsers zooming; min-h-11 = 44 px tap targets (docs/FRONTEND_DESIGN_GUIDE.txt).
export const inputClass =
  'mt-1 min-h-11 w-full rounded-lg border border-control-border bg-surface px-3 py-2 text-base text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:bg-canvas disabled:text-muted'

export const primaryButtonClass =
  'inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 py-2 font-medium text-on-primary hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60'

export const secondaryButtonClass =
  'inline-flex min-h-11 items-center justify-center rounded-lg border border-control-border bg-surface px-4 py-2 font-medium text-ink hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-60'

export const quietButtonClass =
  'inline-flex min-h-11 items-center rounded-lg px-2 font-medium text-primary hover:underline disabled:opacity-60'

export const dangerButtonClass =
  'inline-flex min-h-11 items-center justify-center rounded-lg bg-error-fg px-4 py-2 font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60'
