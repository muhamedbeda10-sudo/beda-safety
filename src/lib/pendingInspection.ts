import type { AnswerResult } from './domain'
import { riyadhDateOf } from './format'

/**
 * An inspection that was sent while its answer never came back. It is kept on
 * this device until the server says whether it was recorded, so that opening the
 * unit again, in another tab or after closing the app, shows the same form with the same id, and not an empty one that
 * would be recorded a second time.
 */
export interface PendingInspection {
  requestId: string
  sentAt: string
  form: {
    result: 'ok' | 'not_ok' | null
    answers: Record<string, AnswerResult>
    itemNotes: Record<string, string>
    values: Record<string, string>
    note: string
    photoUrl: string | null
  }
}

const PREFIX = 'linkmisr.inspection.'

/** The one kept for this person and unit, if it was sent today: another day is another round. */
export function readPending(key: string, today: string): PendingInspection | null {
  try {
    const kept = JSON.parse(localStorage.getItem(PREFIX + key) ?? 'null') as PendingInspection | null
    if (!kept?.requestId || !kept.form) return null
    if (riyadhDateOf(kept.sentAt) === today) return kept
    localStorage.removeItem(PREFIX + key)
    return null
  } catch {
    return null
  }
}

export function keepPending(key: string, pending: PendingInspection) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(pending))
  } catch {
    /* no room or no storage: the open form still holds the id */
  }
}

export function forgetPending(key: string) {
  try {
    localStorage.removeItem(PREFIX + key)
  } catch {
    /* nothing was kept */
  }
}

/**
 * Whether the database itself said no, so nothing was recorded. A dropped line, a
 * timeout or a gateway's own page say nothing about what happened behind them.
 * Once one save is in doubt only the function's own refusal (P0001) settles it: a
 * sign-in that ran out is refused at the door, before anybody looked.
 */
export function wasRefused(status: number, code: string | undefined, inDoubt: boolean): boolean {
  if (inDoubt) return code === 'P0001'
  return status >= 400 && status < 500 && !!code
}
