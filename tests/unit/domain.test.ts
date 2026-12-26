import { describe, expect, it } from 'vitest'
import {
  ALL_PERMISSIONS,
  dueStatus,
  EQUIPMENT_CATEGORIES,
  FACTORIES,
  factoryOfGate,
  gateCode,
  gateUrl,
  obsLevel,
  PERMISSION_REQUIRES,
  readingOutOfRange,
  riskBand,
  startingChecklist,
} from '../../src/lib/domain.ts'

describe('how near a unit is to its date, on 26 December 2026', () => {
  it.each([
    ['2026-12-25', 'overdue'],
    ['2026-12-26', 'due_today'],
    ['2026-12-27', 'due_soon'],
    ['2026-12-29', 'due_soon'], // three days
    ['2026-12-30', 'ok'],
    ['2027-01-01', 'ok'],
    ['2025-12-31', 'overdue'],
  ])('due on %s: %s', (due, expected) => {
    expect(dueStatus(due, '2026-12-26')).toBe(expected)
  })
  it('counts days over the end of a month', () => {
    expect(dueStatus('2027-01-03', '2026-12-31')).toBe('due_soon')
    expect(dueStatus('2027-01-04', '2026-12-31')).toBe('ok')
  })
})

/** The same limits the database is tried with in tests/db/inspections.test.ts. */
describe('what the form says of a number before it is saved', () => {
  it.each<[string, number | null, number | null, boolean]>([
    ['9.99', 10, 15, true],
    ['10', 10, 15, false],
    ['15', 10, 15, false],
    ['15.01', 10, 15, true],
    ['12,5', 10, 15, false],
    ['15,5', 10, 15, true],
    ['-1', 0, null, true],
    ['99999', 0, null, false],
    ['-20', null, 15, false],
    ['', 10, 15, false],
  ])('"%s" between %s and %s is out of range: %s', (raw, min, max, expected) => {
    expect(readingOutOfRange(raw, min, max)).toBe(expected)
  })
})

describe('levels of risk', () => {
  it.each([
    [1, 'low'], [4, 'low'], [5, 'medium'], [9, 'medium'], [10, 'high'], [15, 'high'], [16, 'extreme'], [25, 'extreme'],
  ])('a rating of %s is %s', (rating, band) => {
    expect(riskBand(rating)).toBe(band)
  })
  it.each([
    [1, 1, 'low'], [1, 2, 'low'], [1, 3, 'medium'], [2, 2, 'medium'], [2, 3, 'high'], [3, 3, 'high'],
  ])('an observation of %s x %s is %s', (likelihood, severity, level) => {
    expect(obsLevel(likelihood, severity)).toBe(level)
  })
})

describe('the code on a gate', () => {
  it('is what was printed, and opens its factory from the code or from the address', () => {
    expect(FACTORIES.map(gateCode)).toEqual(['GATE-F1', 'GATE-F2', 'GATE-F2-EXT', 'GATE-F3', 'GATE-F4'])
    expect(gateUrl('F2 EXT')).toBe('https://linkmisr-safety.vercel.app/gate/GATE-F2-EXT')
    for (const f of FACTORIES) {
      expect(factoryOfGate(gateCode(f))).toBe(f)
      expect(factoryOfGate(gateUrl(f))).toBe(f)
    }
    expect(factoryOfGate('EQ-4F7A9C2E')).toBeNull()
  })
})

describe('lists the app hands out', () => {
  it('every permission is there once, and what it needs is one of them', () => {
    expect(new Set(ALL_PERMISSIONS).size).toBe(ALL_PERMISSIONS.length)
    for (const needed of Object.values(PERMISSION_REQUIRES)) expect(ALL_PERMISSIONS).toContain(needed)
  })
  it('every new unit but "other" starts with a list, by its factory and its wire', () => {
    for (const c of EQUIPMENT_CATEGORIES) {
      expect(startingChecklist(c, 'F1', 'Steel').length > 0).toBe(c !== 'other')
    }
    const words = (list: { text: string }[]) => list.map((i) => i.text).join('\n')
    expect(words(startingChecklist('wire', 'F1', 'Fabric'))).toContain('Stitching intact')
    expect(words(startingChecklist('wire', 'F1', 'Steel'))).not.toContain('Stitching intact')
    expect(words(startingChecklist('first_aid', 'F2', 'Steel'))).toContain('Bruise ointment')
    expect(words(startingChecklist('first_aid', 'F1', 'Steel'))).not.toContain('Bruise ointment')
  })
})
