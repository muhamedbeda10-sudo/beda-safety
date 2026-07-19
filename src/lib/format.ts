/**
 * All timestamps are stored as UTC (timestamptz) and displayed
 * in Asia/Riyadh, per the spec. Latin digits for legibility.
 */
const TIME_ZONE = 'Asia/Riyadh'
const LOCALE = 'ar-EG-u-nu-latn'

const dateFmt = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: 'short',
  day: 'numeric',
})

const dateTimeFmt = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/** Format a timestamptz ISO string as an Arabic date. */
export function formatDate(iso: string): string {
  return dateFmt.format(new Date(iso))
}

/** Format a timestamptz ISO string as an Arabic date + time. */
export function formatDateTime(iso: string): string {
  return dateTimeFmt.format(new Date(iso))
}

/** Format a plain `date` column (YYYY-MM-DD) without timezone shifting. */
export function formatDateOnly(dateStr: string): string {
  return dateFmt.format(new Date(dateStr + 'T12:00:00Z'))
}

/** Today's date (YYYY-MM-DD) in Asia/Riyadh. */
export function todayRiyadh(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: TIME_ZONE })
}

/** ISO date N days from today (Asia/Riyadh), for date inputs. */
export function riyadhDatePlusDays(days: number): string {
  const base = new Date(todayRiyadh() + 'T12:00:00Z')
  base.setUTCDate(base.getUTCDate() + days)
  return base.toISOString().slice(0, 10)
}
