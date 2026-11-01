import { RISK_LANGS, setRiskLang, useRiskLang } from '../../lib/riskLang'
import { RISK_LANG_LABEL } from '../../i18n/riskDoc'

/** English / Arabic / both — a three-way switch for how the register reads. */
export function RiskLangToggle({ className = '' }: { className?: string }) {
  const lang = useRiskLang()
  return (
    <div
      role="radiogroup"
      aria-label="Register language"
      className={`inline-flex rounded-xl border border-edge bg-sunken p-0.5 ${className}`}
    >
      {RISK_LANGS.map((l) => {
        const on = l === lang
        return (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setRiskLang(l)}
            className={`h-9 min-w-14 rounded-lg px-3 text-sm font-bold transition ${
              on ? 'bg-surface text-ink shadow-soft' : 'text-mute hover:text-ink'
            }`}
          >
            <span dir="auto">{RISK_LANG_LABEL[l]}</span>
          </button>
        )
      })}
    </div>
  )
}
