import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  datePlusDays,
  nextMonthdaysOnOrAfter,
  nextWeekdayOnOrAfter,
  riyadhDateOf,
  riyadhDatePlusDays,
  riyadhDayRangeUtc,
  riyadhLocalInput,
  riyadhLocalToIso,
  saturdayOf,
  todayRiyadh,
  weekdayOf,
} from '../../src/lib/format.ts'

/** The machine of the tests stands in New York (vitest.config.ts), so its own day is often another one. */
describe('the day in Riyadh', () => {
  afterEach(() => void vi.useRealTimers())

  it.each([
    ['2026-12-24T20:59:00Z', '2026-12-24'], // 23:59 there
    ['2026-12-24T21:00:00Z', '2026-12-25'], // midnight there
    ['2026-12-31T22:30:00Z', '2027-01-01'],
  ])('at %s it is %s', (now, day) => {
    vi.useFakeTimers({ now: new Date(now) })
    expect(todayRiyadh()).toBe(day)
    expect(riyadhDateOf(now)).toBe(day)
    expect(riyadhDatePlusDays(0)).toBe(day)
  })

  it('a day there runs from 21:00 to 21:00 in London', () => {
    expect(riyadhDayRangeUtc('2026-12-26')).toEqual({
      start: '2026-12-25T21:00:00.000Z',
      end: '2026-12-26T21:00:00.000Z',
    })
  })
  it('a time typed in is three hours ahead of London, there and back', () => {
    expect(riyadhLocalToIso('2026-12-26T01:30')).toBe('2026-12-25T22:30:00.000Z')
    expect(riyadhLocalInput('2026-12-25T22:30:00.000Z')).toBe('2026-12-26T01:30')
  })
  it('days are added over the end of a month and a year', () => {
    expect(datePlusDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(datePlusDays('2027-03-01', -1)).toBe('2027-02-28')
  })
})

/** What the form of a unit writes as its first date. 26 December 2026 is a Saturday. */
describe('the first date of a unit', () => {
  it.each([
    [6, '2026-12-26'], // today counts
    [0, '2026-12-27'],
    [5, '2027-01-01'],
  ])('weekday %s: %s', (weekday, expected) => {
    expect(nextWeekdayOnOrAfter('2026-12-26', weekday)).toBe(expected)
    expect(weekdayOf(expected)).toBe(weekday)
  })
  it.each<[string, number[], string]>([
    ['2026-12-26', [26], '2026-12-26'],
    ['2026-12-26', [25], '2027-01-25'],
    ['2027-01-04', [15, 1], '2027-01-15'],
    ['2027-01-16', [15, 1], '2027-02-01'],
    ['2027-02-01', [31], '2027-02-28'],
    ['2026-12-31', [31], '2026-12-31'],
  ])('from %s, on the days %s: %s', (from, days, expected) => {
    expect(nextMonthdaysOnOrAfter(from, days)).toBe(expected)
  })
  it('the week of the plant starts on Saturday', () => {
    expect(saturdayOf('2026-12-26')).toBe('2026-12-26')
    expect(saturdayOf('2027-01-01')).toBe('2026-12-26')
    expect(saturdayOf('2027-01-02')).toBe('2027-01-02')
  })
})
