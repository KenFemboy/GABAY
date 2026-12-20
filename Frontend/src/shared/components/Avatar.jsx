import { initials } from '../utils/initials'

/** Round initials next to a name. Decorative: the name is always written beside it. */
export default function Avatar({ name, className = 'h-10 w-10 text-sm' }) {
  return (
    <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-full bg-primary-tint font-bold text-primary-dark ${className}`}>
      {initials(name)}
    </span>
  )
}
