import { LANGUAGES } from '../i18n/translate'
import useT from '../i18n/useT'

/** English / Filipino switch (remembered per browser). */
export default function LanguageToggle({ className = '' }) {
  const { lang, setLang, t } = useT()
  return (
    <div aria-label={t('lang.label')} className={`inline-flex rounded-control border border-line-strong bg-surface p-0.5 ${className}`} role="group">
      {LANGUAGES.map((code) => (
        <button
          aria-pressed={lang === code}
          className={`min-h-11 min-w-11 rounded-[8px] px-3 text-sm font-semibold ${lang === code ? 'bg-primary text-white' : 'text-body2 hover:bg-ground'}`}
          key={code}
          lang={code}
          onClick={() => setLang(code)}
          type="button"
        >
          {t(`lang.${code}`)}
        </button>
      ))}
    </div>
  )
}
