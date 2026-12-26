import { describe, expect, it } from 'vitest'
import { unit, type Scene } from './scene.ts'
import { useDatabase } from './use-database.ts'

/**
 * When a unit next comes round. Every expected date was counted by hand on this:
 *
 *   December 2026      Fr 25  Sa 26  Su 27  Mo 28  Tu 29  We 30  Th 31
 *   January 2027       Fr 1, 8, 15, 22, 29      Su 3, 10, 17, 24, 31
 *   February 2027      28 days, Mo 1, Su 28
 *   February 2028      29 days
 */
const { scene } = useDatabase()

const FRIDAY = 5
const SUNDAY = 0

interface Schedule {
  frequency: string
  weekday?: number
  monthdays?: number[]
  every?: number
}
const next = (s: Scene, { frequency, weekday, monthdays, every }: Schedule, from: string) =>
  s.one('select fn_next_due_after($1, $2, $3, $4, $5)', [
    frequency,
    weekday ?? null,
    monthdays ?? null,
    every ?? null,
    from,
  ])
const restOn = (s: Scene, weekday: number) =>
  s.sql("insert into holidays (kind, weekday) values ('weekly', $1)", [weekday])
const closedOn = (s: Scene, date: string) =>
  s.sql("insert into holidays (kind, holiday_date) values ('date', $1)", [date])

describe('with no holidays', () => {
  it.each<[string, Schedule, string, string]>([
    ['daily: tomorrow', { frequency: 'daily' }, '2026-12-26', '2026-12-27'],
    ['daily: over the end of the year', { frequency: 'daily' }, '2026-12-31', '2027-01-01'],

    ['weekly, no day chosen: 7 days', { frequency: 'weekly' }, '2026-12-26', '2027-01-02'],
    ['weekly on Sunday, done on Saturday: tomorrow', { frequency: 'weekly', weekday: SUNDAY }, '2026-12-26', '2026-12-27'],
    ['weekly on Sunday, done on Sunday: the next one, not today', { frequency: 'weekly', weekday: SUNDAY }, '2026-12-27', '2027-01-03'],
    ['weekly on Sunday, done on Monday: 6 days', { frequency: 'weekly', weekday: SUNDAY }, '2026-12-28', '2027-01-03'],

    ['every two weeks, no day chosen: 14 days', { frequency: 'biweekly' }, '2026-12-26', '2027-01-09'],
    ['every two weeks on Sunday, done on Saturday: 8 days, not 1', { frequency: 'biweekly', weekday: SUNDAY }, '2026-12-26', '2027-01-03'],
    ['every two weeks on Sunday, done on Sunday: 14 days', { frequency: 'biweekly', weekday: SUNDAY }, '2026-12-27', '2027-01-10'],

    ['every 10 days', { frequency: 'every_n_days', every: 10 }, '2026-12-26', '2027-01-05'],
    ['every single day', { frequency: 'every_n_days', every: 1 }, '2026-12-26', '2026-12-27'],

    ['monthly, no day chosen: the same day next month', { frequency: 'monthly' }, '2026-12-26', '2027-01-26'],
    ['monthly, no day chosen, from the 31st: the last day of a short month', { frequency: 'monthly' }, '2027-01-31', '2027-02-28'],
    ['monthly on the 15th, still ahead this month', { frequency: 'monthly', monthdays: [15] }, '2027-01-04', '2027-01-15'],
    ['monthly on the 15th, done on the 15th: next month', { frequency: 'monthly', monthdays: [15] }, '2027-01-15', '2027-02-15'],
    ['the 1st and the 15th: the nearer one', { frequency: 'monthly', monthdays: [1, 15] }, '2027-01-04', '2027-01-15'],
    ['the 1st and the 15th, after the 15th: the 1st', { frequency: 'monthly', monthdays: [1, 15] }, '2027-01-15', '2027-02-01'],
    ['days written out of order', { frequency: 'monthly', monthdays: [20, 5] }, '2027-01-06', '2027-01-20'],
    ['the 31st in February: its last day', { frequency: 'monthly', monthdays: [31] }, '2027-02-01', '2027-02-28'],
    ['the 31st, done on the last day of February: the 31st of March', { frequency: 'monthly', monthdays: [31] }, '2027-02-28', '2027-03-31'],
    ['the 30th in February of a leap year', { frequency: 'monthly', monthdays: [30] }, '2028-02-01', '2028-02-29'],
  ])('%s', (_name, schedule, from, expected) =>
    scene(async (s) => {
      expect(await next(s, schedule, from)).toBe(expected)
    })(),
  )
})

describe('with Friday off', () => {
  it.each<[string, Schedule, string, string]>([
    ['daily, done on Thursday: Saturday', { frequency: 'daily' }, '2026-12-24', '2026-12-26'],
    ['daily, done on Saturday: Sunday', { frequency: 'daily' }, '2026-12-26', '2026-12-27'],
    ['weekly, done on a Friday: the Saturday after', { frequency: 'weekly' }, '2026-12-25', '2027-01-02'],
    ['weekly on Friday itself: Saturday', { frequency: 'weekly', weekday: FRIDAY }, '2026-12-26', '2027-01-02'],
    ['every 6 days, landing on Friday: Saturday', { frequency: 'every_n_days', every: 6 }, '2026-12-26', '2027-01-02'],
    ['monthly on the 15th, a Friday: the 16th', { frequency: 'monthly', monthdays: [15] }, '2026-12-26', '2027-01-16'],
  ])('%s', (_name, schedule, from, expected) =>
    scene(async (s) => {
      await restOn(s, FRIDAY)
      expect(await next(s, schedule, from)).toBe(expected)
    })(),
  )
})

describe('with dated holidays', () => {
  it(
    'goes past a holiday that follows the day off',
    scene(async (s) => {
      await restOn(s, FRIDAY)
      await closedOn(s, '2026-12-26')
      // Thursday 24 -> 25 is Friday, 26 is closed -> Sunday 27
      expect(await next(s, { frequency: 'daily' }, '2026-12-24')).toBe('2026-12-27')
    }),
  )

  it(
    'a holiday between today and the date moves nothing',
    scene(async (s) => {
      await closedOn(s, '2026-12-28')
      expect(await next(s, { frequency: 'weekly' }, '2026-12-26')).toBe('2027-01-02')
    }),
  )

  it(
    'goes past a long closing, here nine days with a Friday at its end',
    scene(async (s) => {
      await restOn(s, FRIDAY)
      // 27 December to 31 December, and 1 January is a Friday; then 2, 3 and 4 January
      for (const d of ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31']) await closedOn(s, d)
      for (const d of ['2027-01-02', '2027-01-03', '2027-01-04']) await closedOn(s, d)
      expect(await next(s, { frequency: 'daily' }, '2026-12-26')).toBe('2027-01-05')
    }),
  )
})

describe('after an inspection is saved', () => {
  const due = (s: Scene, id: string) => s.one('select next_due_date from equipment where id = $1', [id])

  it(
    'counts from the day of the inspection, not from the date that was missed',
    scene(async (s) => {
      await s.at('2026-12-26 10:00+03')
      const late = await unit(s, { frequency: 'every_n_days', interval_days: 10, next_due_date: '2026-12-01' })
      await s.call('inspector', 'fn_submit_equipment_inspection', { p_equipment_id: late.id, p_result: 'ok' })
      expect(await due(s, late.id)).toBe('2027-01-05')
    }),
  )

  it(
    'the day is the day in Riyadh: 01:30 on Friday there is still Thursday in London',
    scene(async (s) => {
      await s.at('2026-12-24 22:30+00')
      const u = await unit(s, { frequency: 'daily' })
      await s.call('inspector', 'fn_submit_equipment_inspection', { p_equipment_id: u.id, p_result: 'ok' })
      expect(await due(s, u.id)).toBe('2026-12-26')
    }),
  )

  it(
    'takes the schedule and the days off of the unit into account',
    scene(async (s) => {
      await s.at('2026-12-26 10:00+03')
      await restOn(s, FRIDAY)
      const weekly = await unit(s, { frequency: 'weekly', schedule_weekday: SUNDAY })
      const twoWeeks = await unit(s, { frequency: 'biweekly', schedule_weekday: SUNDAY })
      const monthly = await unit(s, { frequency: 'monthly', schedule_monthdays: '{1,15}' })
      for (const { id } of [weekly, twoWeeks, monthly]) {
        await s.call('inspector', 'fn_submit_equipment_inspection', { p_equipment_id: id, p_result: 'ok' })
      }
      expect(await due(s, weekly.id)).toBe('2026-12-27')
      expect(await due(s, twoWeeks.id)).toBe('2027-01-03')
      // the 1st of January is a Friday
      expect(await due(s, monthly.id)).toBe('2027-01-02')
    }),
  )

  it(
    'a failed inspection moves the date too',
    scene(async (s) => {
      await s.at('2026-12-26 10:00+03')
      const u = await unit(s, { frequency: 'weekly' })
      await s.call('inspector', 'fn_submit_equipment_inspection', { p_equipment_id: u.id, p_result: 'not_ok' })
      expect(await due(s, u.id)).toBe('2027-01-02')
    }),
  )
})

describe('after an inspection is deleted', () => {
  const inspected = (s: Scene, id: string, at: string) =>
    s.one(
      `insert into inspections (equipment_id, inspector_id, overall_result, inspected_at)
       select $1, id, 'pass', $2 from profiles where role = 'owner' returning id`,
      [id, at],
    )

  it(
    'the date goes back to what the inspection before it gave, by the day in Riyadh',
    scene(async (s) => {
      await s.at('2026-12-26 10:00+03')
      const u = await unit(s, { frequency: 'every_n_days', interval_days: 14, next_due_date: '2027-01-08' })
      // 01:30 on the 11th in Riyadh
      await inspected(s, u.id, '2026-12-10 22:30+00')
      // the latest one left counts, not the first ever
      await inspected(s, u.id, '2026-11-27 09:00+03')
      const last = await inspected(s, u.id, '2026-12-25 09:00+03')
      await s.call('corrector', 'fn_delete_inspection', { p_inspection_id: last })
      expect(await s.one('select next_due_date from equipment where id = $1', [u.id])).toBe('2026-12-25')
    }),
  )

  it(
    'deleting an older one leaves the date',
    scene(async (s) => {
      await s.at('2026-12-26 10:00+03')
      const u = await unit(s, { frequency: 'biweekly', next_due_date: '2027-01-08' })
      const old = await inspected(s, u.id, '2026-12-11 09:00+03')
      await inspected(s, u.id, '2026-12-25 09:00+03')
      await s.call('corrector', 'fn_delete_inspection', { p_inspection_id: old })
      expect(await s.one('select next_due_date from equipment where id = $1', [u.id])).toBe('2027-01-08')
    }),
  )

  it(
    'with none left, the unit is due today',
    scene(async (s) => {
      await s.at('2026-12-26 10:00+03')
      const u = await unit(s, { frequency: 'monthly', next_due_date: '2027-01-26' })
      const only = await inspected(s, u.id, '2026-12-26 09:00+03')
      await s.call('corrector', 'fn_delete_inspection', { p_inspection_id: only })
      expect(await s.one('select next_due_date from equipment where id = $1', [u.id])).toBe('2026-12-26')
    }),
  )

  it(
    'the chosen weekday, days of the month and days off hold here too',
    scene(async (s) => {
      await s.at('2027-01-20 10:00+03')
      await restOn(s, FRIDAY)
      // the inspection before the deleted one was on Saturday 26 December
      const cases: [Record<string, unknown>, string][] = [
        [{ frequency: 'weekly', schedule_weekday: SUNDAY }, '2026-12-27'],
        [{ frequency: 'biweekly', schedule_weekday: SUNDAY }, '2027-01-03'],
        // the 15th of January is a Friday
        [{ frequency: 'monthly', schedule_monthdays: '{15}' }, '2027-01-16'],
      ]
      for (const [schedule, expected] of cases) {
        const u = await unit(s, schedule)
        await inspected(s, u.id, '2026-12-26 09:00+03')
        const last = await inspected(s, u.id, '2027-01-20 09:00+03')
        await s.call('corrector', 'fn_delete_inspection', { p_inspection_id: last })
        expect(await s.one('select next_due_date from equipment where id = $1', [u.id])).toBe(expected)
      }
    }),
  )

  it(
    'due today is the day in Riyadh',
    scene(async (s) => {
      await s.at('2026-12-26 22:30+00')
      const u = await unit(s)
      const only = await inspected(s, u.id, '2026-12-26 09:00+03')
      await s.call('corrector', 'fn_delete_inspection', { p_inspection_id: only })
      expect(await s.one('select next_due_date from equipment where id = $1', [u.id])).toBe('2026-12-27')
    }),
  )
})
