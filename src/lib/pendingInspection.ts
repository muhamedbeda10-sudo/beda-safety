import type { AnswerResult } from './domain'

/**
 * An inspection that was sent while its answer never came back. It is kept for
 * this tab until the server says whether it was recorded, so that opening the
 * unit again shows the same form with the same id, and not an empty one that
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
/** After this a unit is looked at again, not sent again. */
const KEPT_FOR = 12 * 60 * 60 * 1000

export function readPending(key: string, now = Date.now()): PendingInspection | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(PREFIX + key) ?? 'null') as PendingInspection | null
    if (!kept?.requestId || !kept.form) return null
    return now - Date.parse(kept.sentAt) < KEPT_FOR ? kept : null
  } catch {
    return null
  }
}

export function keepPending(key: string, pending: PendingInspection) {
  try {
    sessionStorage.setItem(PREFIX + key, JSON.stringify(pending))
  } catch {
    /* no room or no storage: the open form still holds the id */
  }
}

export function forgetPending(key: string) {
  try {
    sessionStorage.removeItem(PREFIX + key)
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
