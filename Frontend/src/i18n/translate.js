import en from './en'
import fil from './fil'

export const LANGUAGES = ['en', 'fil']
export const STORAGE_KEY = 'gabay.lang'
const DICTIONARIES = { en, fil }

/**
 * Look up a string. With vars.count, "<key>.one" / "<key>.other" are tried first.
 * Order: chosen language, then English, then the key itself (so a missing string is visible).
 */
export function translate(lang, key, vars = {}) {
  const dicts = [DICTIONARIES[lang] ?? en, en]
  const candidates = vars.count === undefined ? [key] : [`${key}.${vars.count === 1 ? 'one' : 'other'}`, `${key}.one`, key]
  let text
  for (const dict of dicts) {
    text = candidates.map((k) => dict[k]).find((v) => v !== undefined)
    if (text !== undefined) break
  }
  if (text === undefined) return key
  return text.replace(/\{(\w+)\}/g, (match, name) => (vars[name] === undefined ? match : String(vars[name])))
}

export function initialLanguage() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return LANGUAGES.includes(saved) ? saved : 'en'
  } catch {
    return 'en'
  }
}
