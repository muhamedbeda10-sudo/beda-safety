/**
 * All timestamps are stored as UTC (timestamptz) and displayed
 * in Asia/Riyadh, per the spec.
 */
const TIME_ZONE = 'Asia/Riyadh'
const LOCALE = 'en-GB'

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

const timeFmt = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
})

/** Format a timestamptz ISO string as an Asia/Riyadh time (HH:MM). */
export function formatTime(iso: string): string {
  return timeFmt.format(new Date(iso))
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

/** ISO date N days from a given YYYY-MM-DD date. */
export function datePlusDays(dateStr: string, days: number): string {
  const base = new Date(dateStr + 'T12:00:00Z')
  base.setUTCDate(base.getUTCDate() + days)
  return base.toISOString().slice(0, 10)
}

/**
 * UTC bounds [start, end) covering a single Asia/Riyadh calendar day.
 * Riyadh is a fixed UTC+3 (no DST), so the offset is constant.
 */
export function riyadhDayRangeUtc(dateStr: string): { start: string; end: string } {
  const start = new Date(`${dateStr}T00:00:00+03:00`)
  const end = new Date(start.getTime() + 86_400_000)
  return { start: start.toISOString(), end: end.toISOString() }
}

/** The Asia/Riyadh calendar date (YYYY-MM-DD) for a timestamptz ISO string. */
export function riyadhDateOf(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: TIME_ZONE })
}

/** Weekday index (0=Sunday … 6=Saturday) of a YYYY-MM-DD date. */
export function weekdayOf(dateStr: string): number {
  return new Date(dateStr + 'T12:00:00Z').getUTCDay()
}

/** The nearest date (YYYY-MM-DD) on or after `dateStr` that falls on `weekday`. */
export function nextWeekdayOnOrAfter(dateStr: string, weekday: number): string {
  const base = new Date(dateStr + 'T12:00:00Z')
  const diff = (weekday - base.getUTCDay() + 7) % 7
  base.setUTCDate(base.getUTCDate() + diff)
  return base.toISOString().slice(0, 10)
}

/**
 * The nearest date (YYYY-MM-DD) on or after `dateStr` whose day-of-month is
 * `day` (clamped to short months, e.g. 31 → Feb 28).
 */
export function nextMonthdayOnOrAfter(dateStr: string, day: number): string {
  const base = new Date(dateStr + 'T12:00:00Z')
  for (let add = 0; add < 2; add++) {
    const y = base.getUTCFullYear()
    const m = base.getUTCMonth() + add
    const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
    const cand = new Date(Date.UTC(y, m, Math.min(day, dim), 12))
    if (cand.toISOString().slice(0, 10) >= dateStr) return cand.toISOString().slice(0, 10)
  }
  return dateStr
}

/**
 * The nearest date (YYYY-MM-DD) on or after `dateStr` whose day-of-month is one
 * of `days` (each clamped to short months, e.g. 31 → Feb 28).
 */
export function nextMonthdaysOnOrAfter(dateStr: string, days: number[]): string {
  const candidates = days
    .map((d) => nextMonthdayOnOrAfter(dateStr, d))
    .filter((d) => d >= dateStr)
    .sort()
  return candidates[0] ?? dateStr
}

/** Short Arabic weekday + day/month label for a YYYY-MM-DD date. */
export function shortDayLabel(dateStr: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone: TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
  }).format(new Date(dateStr + 'T12:00:00Z'))
}

/** Riyadh is UTC+3 all year (no daylight saving). */
const RIYADH_OFFSET_MS = 3 * 60 * 60 * 1000

/** A timestamptz as the value of a datetime-local input, in Asia/Riyadh. */
export function riyadhLocalInput(iso: string): string {
  return new Date(new Date(iso).getTime() + RIYADH_OFFSET_MS).toISOString().slice(0, 16)
}

/** The value of a datetime-local input (Asia/Riyadh) as an ISO timestamp. */
export function riyadhLocalToIso(local: string): string {
  return new Date(`${local}:00+03:00`).toISOString()
}

/** The Saturday on or before a date: the plant's week runs Saturday to Friday. */
export function saturdayOf(date: string): string {
  return datePlusDays(date, -((weekdayOf(date) - 6 + 7) % 7))
}
