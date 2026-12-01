import { Link } from 'react-router-dom'

import { buttonClass } from '../forms/styles'

/**
 * A button, or a link that looks like one (pass `to`).
 * variant: primary (teal) | dark (ink) | secondary (outline) | ghost | danger.
 * Icon-only buttons must pass aria-label.
 */
export default function Button({ variant = 'primary', to, icon: Icon, className = '', children, type = 'button', ...rest }) {
  const classes = `${buttonClass(variant)} ${className}`.trim()
  const content = (
    <>
      {Icon && <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />}
      {children}
    </>
  )
  if (to) {
    return <Link className={classes} to={to} {...rest}>{content}</Link>
  }
  return <button className={classes} type={type} {...rest}>{content}</button>
}
