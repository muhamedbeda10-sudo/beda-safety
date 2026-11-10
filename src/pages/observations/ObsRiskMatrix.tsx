import { OBS_LEVEL_CLASS, obsLevel, type ObsLevel } from '../../lib/domain'
import { t } from '../../i18n/ar'

/** The level as a small coloured pill. */
export function ObsLevelBadge({ level, className = '' }: { level: ObsLevel | string; className?: string }) {
  const lv = (['low', 'medium', 'high'].includes(level) ? level : 'low') as ObsLevel
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${OBS_LEVEL_CLASS[lv]} ${className}`}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
      {t.obs.levels[lv]}
    </span>
  )
}

/**
 * The 3 x 3 matrix. Likelihood runs up the side (most likely on top), severity
 * along the bottom. Tapping a cell sets both; read-only it just marks the cell.
 */
export function ObsRiskMatrix({
  likelihood,
  severity,
  onChange,
  label,
}: {
  likelihood: number | null
  severity: number | null
  onChange?: (likelihood: number, severity: number) => void
  label: string
}) {
  const rows = [3, 2, 1]
  const cols = [1, 2, 3]
  const current = likelihood && severity ? obsLevel(likelihood, severity) : null

  return (
    <div>
      <div role="group" aria-label={label} className="grid grid-cols-[auto_repeat(3,minmax(0,1fr))] gap-1.5">
        {rows.map((l) => (
          <div key={l} className="contents">
            <div className="flex items-center justify-end pe-1 text-end text-[11px] font-bold leading-tight text-mute">
              {t.obs.likelihoods[l - 1]}
            </div>
            {cols.map((s) => {
              const lv = obsLevel(l, s)
              const selected = likelihood === l && severity === s
              const cls = `flex h-12 items-center justify-center rounded-xl text-sm font-extrabold tabular-nums transition ${OBS_LEVEL_CLASS[lv]} ${
                selected
                  ? 'ring-4 ring-teal-600 ring-offset-2 ring-offset-surface dark:ring-teal-400'
                  : onChange
                    ? 'opacity-70 hover:opacity-100'
                    : 'opacity-45'
              }`
              const title = `${t.obs.likelihood}: ${t.obs.likelihoods[l - 1]} · ${t.obs.severity}: ${t.obs.severities[s - 1]} → ${t.obs.levels[lv]}`
              return onChange ? (
                <button
                  key={s}
                  type="button"
                  aria-pressed={selected}
                  aria-label={title}
                  title={title}
                  onClick={() => onChange(l, s)}
                  className={cls}
                >
                  {l * s}
                </button>
              ) : (
                <div key={s} className={cls} title={title} aria-current={selected || undefined}>
                  {l * s}
                </div>
              )
            })}
          </div>
        ))}
        <div />
        {cols.map((s) => (
          <div key={s} className="pt-0.5 text-center text-[11px] font-bold leading-tight text-mute">
            {t.obs.severities[s - 1]}
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-[11px] font-semibold text-faint">
        <span>↑ {t.obs.likelihood}</span>
        <span>{t.obs.severity} →</span>
      </div>
      {current && (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <ObsLevelBadge level={current} />
          <span className="text-mute">{t.obs.levelActions[current]}</span>
        </p>
      )}
    </div>
  )
}
