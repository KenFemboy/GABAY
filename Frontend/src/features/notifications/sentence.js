/** "Andrea M.'s report is ready to check": the sentence for one notification. */
export function sentence(note, t, locale) {
  const details = note.details ?? {}
  const date = details.date
    ? new Date(`${details.date}T00:00:00`).toLocaleDateString(locale, { month: 'long', day: 'numeric' })
    : ''
  return t(`notify.${note.kind}`, { name: note.learner_name ?? details.name ?? '', goal: details.goal ?? '', date })
}
