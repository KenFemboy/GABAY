// Shared control styles on the Stage 17 tokens (index.css @theme).
// Every control is at least 44px tall, 48px on phones (min-h-12 below sm). 16px input text
// stops phone browsers zooming. Controls: 10px radius (rounded-control).

const control = 'min-h-12 sm:min-h-11 rounded-control'

export const inputClass =
  `mt-1 ${control} w-full border border-line-strong bg-surface px-3 py-2 text-base text-ink placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:bg-ground disabled:text-muted`

const buttonBase =
  `inline-flex ${control} items-center justify-center gap-2 px-4 py-2 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60`

/** Button looks: primary (teal), dark (ink), secondary (outline), ghost (text only), danger. */
export const BUTTON_VARIANTS = {
  primary: `${buttonBase} bg-primary text-white hover:bg-primary-dark`,
  dark: `${buttonBase} bg-ink text-white hover:bg-body2`,
  secondary: `${buttonBase} border border-line-strong bg-surface text-ink hover:bg-ground`,
  ghost: `${buttonBase} text-primary hover:bg-primary-wash`,
  danger: `${buttonBase} bg-danger text-white hover:bg-danger-text`,
}

export const buttonClass = (variant = 'primary') => BUTTON_VARIANTS[variant] ?? BUTTON_VARIANTS.primary

// Stage 16 names, still used by screens not yet rebuilt.
export const primaryButtonClass = BUTTON_VARIANTS.primary
export const secondaryButtonClass = BUTTON_VARIANTS.secondary
export const quietButtonClass = `inline-flex ${control} items-center px-2 font-semibold text-primary hover:underline disabled:opacity-60`
export const dangerButtonClass = BUTTON_VARIANTS.danger

/** White card, 1px line border, 14px radius, no shadow. */
export const cardClass = 'rounded-card border border-line bg-surface'
