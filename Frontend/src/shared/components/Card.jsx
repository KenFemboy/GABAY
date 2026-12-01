import { cardClass } from '../forms/styles'

/** White card with a 1px line border and 14px radius. No shadow, no gradient. */
export default function Card({ as: Tag = 'section', padded = true, className = '', children, ...rest }) {
  return (
    <Tag className={`${cardClass} ${padded ? 'p-4 sm:p-5' : ''} ${className}`.trim()} {...rest}>
      {children}
    </Tag>
  )
}
