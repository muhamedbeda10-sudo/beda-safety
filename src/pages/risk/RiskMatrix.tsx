import {
  RISK_LIKELIHOOD,
  RISK_SEVERITY,
  RISK_BAND_CLASS,
  riskBand,
  type RiskBand,
} from '../../lib/domain'
import { t } from '../../i18n/ar'
import { useRiskLang, type RiskLang } from '../../lib/riskLang'
import {
  RISK_BANDS_AR,
  RISK_LIKELIHOOD_AR,
  RISK_SEVERITY_AR,
  docLabel,
} from '../../i18n/riskDoc'

const BANDS: RiskBand[] = ['low', 'medium', 'high', 'extreme']

/** A rating, coloured by its band. Used in the register, the matrix and print. */
export function RatingCell({ rating, className = '' }: { rating: number; className?: string }) {
  return (
    <span
      className={`inline-flex h-7 min-w-7 items-center justify-center rounded-md px-1.5 text-sm font-extrabold ${
        RISK_BAND_CLASS[riskBand(rating)]
      } ${className}`}
    >
      {rating}
    </span>
  )
}

/**
 * The matrix itself, severity across and likelihood down. It is here because
 * a number between 1 and 25 means nothing to a crew on its own — the grid is
 * what tells them whether a 12 is something to watch or something to stop for.
 */
/** A matrix label in the register's language; both stacked when mixed. */
function Bi({ lang, en, ar }: { lang: RiskLang; en: string; ar: string }) {
  if (lang === 'en') return <>{en}</>
  if (lang === 'ar') return <span dir="rtl">{ar}</span>
  return (
    <>
      {en}
      <span className="block font-semibold text-faint" dir="rtl">
        {ar}
      </span>
    </>
  )
}

export function RiskMatrix() {
  const lang = useRiskLang()
  return (
    <div className="space-y-3" dir={lang === 'ar' ? 'rtl' : undefined}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] border-separate border-spacing-0.5 text-center text-xs">
          <thead>
            <tr>
              <th className="p-1.5 text-start text-[10px] font-bold uppercase tracking-wider text-faint">
                {docLabel(lang, 'likelihood', ' · ')} / {docLabel(lang, 'severity', ' · ')}
              </th>
              {RISK_SEVERITY.map((label, s) => (
                <th key={label} className="p-1.5 align-bottom font-bold text-mute">
                  <span className="block text-faint">{s + 1}</span>
                  <Bi lang={lang} en={label} ar={RISK_SEVERITY_AR[s]} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {RISK_LIKELIHOOD.map((label, l) => (
              <tr key={label}>
                <th className="whitespace-nowrap p-1.5 text-start font-bold text-mute">
                  <span className="me-1 text-faint">{l + 1}</span>
                  <Bi lang={lang} en={label} ar={RISK_LIKELIHOOD_AR[l]} />
                </th>
                {RISK_SEVERITY.map((sev, s) => {
                  const rating = (l + 1) * (s + 1)
                  return (
                    <td
                      key={sev}
                      className={`rounded-md p-2 font-extrabold ${RISK_BAND_CLASS[riskBand(rating)]}`}
                    >
                      {rating}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
        {BANDS.map((band) => (
          <li key={band} className="flex items-center gap-1.5 text-xs font-semibold text-body">
            <span className={`h-3.5 w-3.5 rounded ${RISK_BAND_CLASS[band]}`} />
            {lang === 'en' && t.risk.bands[band]}
            {lang === 'ar' && <span dir="rtl">{RISK_BANDS_AR[band]}</span>}
            {lang === 'mix' && (
              <span>
                {t.risk.bands[band]} · <span dir="rtl">{RISK_BANDS_AR[band]}</span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
