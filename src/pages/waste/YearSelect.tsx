import { FIRST_YEAR } from '../../lib/waste'
import { selectCls } from '../../components/ui'
import { t } from '../../i18n/ar'

export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/** The year in the address, or this one. */
export function yearFrom(params: URLSearchParams, today: string): number {
  const now = Number(today.slice(0, 4))
  const y = Number(params.get('year'))
  return Number.isInteger(y) && y >= FIRST_YEAR && y <= now ? y : now
}

export function YearSelect({
  year,
  today,
  onChange,
}: {
  year: number
  today: string
  onChange: (year: string) => void
}) {
  const now = Number(today.slice(0, 4))
  return (
    <select
      aria-label={t.waste.year}
      className={selectCls}
      value={year}
      onChange={(e) => onChange(e.target.value === String(now) ? '' : e.target.value)}
    >
      {Array.from({ length: now - FIRST_YEAR + 1 }, (_, i) => now - i).map((y) => (
        <option key={y} value={y}>
          {y}
        </option>
      ))}
    </select>
  )
}
