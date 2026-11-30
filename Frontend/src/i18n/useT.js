import { useContext } from 'react'

import { LanguageContext } from './context'
import { translate } from './translate'

const FALLBACK = { lang: 'en', setLang: () => {}, t: (key, vars) => translate('en', key, vars) }

/** { t, lang, setLang }. Outside a LanguageProvider (e.g. isolated tests) it uses English. */
export default function useT() {
  return useContext(LanguageContext) ?? FALLBACK
}
