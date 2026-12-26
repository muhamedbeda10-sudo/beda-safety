import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetPending, keepPending, readPending, wasRefused } from '../../src/lib/pendingInspection.ts'

/** Half past ten at night in Riyadh. */
const sentAt = '2026-12-26T19:30:00.000Z'
const TODAY = '2026-12-26'
const pending = {
  requestId: 'one',
  sentAt,
  form: { result: 'ok' as const, answers: {}, itemNotes: {}, values: {}, note: 'dented', photoUrl: null },
}

describe('a form whose answer never came back', () => {
  beforeEach(() => {
    const kept = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
      removeItem: (k: string) => void kept.delete(k),
    })
  })
  afterEach(() => void vi.unstubAllGlobals())

  it('is there again as it was, for that unit alone, until it is settled', () => {
    keepPending('a', pending)
    expect(readPending('a', TODAY)).toEqual(pending)
    expect(readPending('b', TODAY)).toBeNull()
    forgetPending('a')
    expect(readPending('a', TODAY)).toBeNull()
  })

  it('is let go when the day in Riyadh is over', () => {
    keepPending('a', pending)
    expect(readPending('a', TODAY)).toEqual(pending)
    expect(readPending('a', '2026-12-27')).toBeNull()
    expect(readPending('a', TODAY)).toBeNull()
  })

  it('without storage nothing breaks', () => {
    vi.stubGlobal('localStorage', undefined)
    keepPending('a', pending)
    expect(readPending('a', TODAY)).toBeNull()
  })
})

describe('whether the database itself said no', () => {
  it.each([
    ['a rule of the database', 400, 'P0001', false, true],
    ['no answer at all', 0, '', false, false],
    ['a gateway', 502, undefined, false, false],
    ['a page of a gateway, with no code', 404, undefined, false, false],
    // once one save is in doubt, a sign-in that ran out settles nothing
    ['signed out, after one in doubt', 401, 'PGRST301', true, false],
    ['a rule of the database, after one in doubt', 400, 'P0001', true, true],
  ])('%s', (_name, status, code, inDoubt, refused) => {
    expect(wasRefused(status, code, inDoubt)).toBe(refused)
  })
})
