import { RISK_LANGS, setRiskLang, useRiskLang } from '../../lib/riskLang'
import { RISK_LANG_LABEL } from '../../i18n/riskDoc'

/** English / Arabic / both — a three-way switch for how the register reads. */
export function RiskLangToggle({ className = '' }: { className?: string }) {
  const lang = useRiskLang()
  return (
    <div
      role="radiogroup"
      aria-label="Register language"
      className={`hd-segmented ${className}`}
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
          >
            <span dir="auto">{RISK_LANG_LABEL[l]}</span>
          </button>
        )
      })}
    </div>
  )
}
