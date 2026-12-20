/** Small wrapper around localStorage for unsaved forms. Every call is safe when storage is blocked or full. */

export function readDraft(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? null
  } catch {
    return null
  }
}

/** Returns true when the draft is really stored. */
export function writeDraft(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function removeDraft(key) {
  try {
    localStorage.removeItem(key)
  } catch {
    // storage unavailable; nothing to remove
  }
}

/** Keys of the stored drafts that start with `prefix`. */
export function draftKeys(prefix) {
  try {
    return Object.keys(localStorage).filter((key) => key.startsWith(prefix))
  } catch {
    return []
  }
}
