/** A last sign-in in friendly words: "Today", "Yesterday", "6 days ago", "January 9" or "Never". */
export function lastSignIn(iso, t, locale, now = new Date()) {
  if (!iso) return t('users.never')
  const at = new Date(iso)
  const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((midnight(now) - midnight(at)) / 86_400_000)
  if (days <= 0) return t('users.today')
  if (days === 1) return t('users.yesterday')
  if (days < 7) return t('users.daysAgo', { count: days })
  return at.toLocaleDateString(locale, {
    month: 'long', day: 'numeric', ...(at.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  })
}

/** active | waiting (an active account that has never been used) | inactive */
export const accountState = (user) => {
  if (user.status !== 'active') return 'inactive'
  return user.last_login_at ? 'active' : 'waiting'
}
