import { useCallback, useEffect, useMemo, useState } from 'react'

import { LanguageContext } from './context'
import { STORAGE_KEY, initialLanguage, translate } from './translate'

/** English / Filipino. The choice is remembered in this browser and sets <html lang>. */
export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(initialLanguage)

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const setLang = useCallback((next) => {
    setLangState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // storage unavailable: the choice lasts for this page only
    }
  }, [])

  const t = useCallback((key, vars) => translate(lang, key, vars), [lang])
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t])
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}
