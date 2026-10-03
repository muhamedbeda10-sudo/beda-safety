import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { AppUpdate } from '../lib/domain'
import { useAuth } from '../auth/AuthProvider'
import { formatDateOnly } from '../lib/format'
import { Modal, btnPrimary } from './ui'
import { t } from '../i18n/ar'

const SEEN_KEY = 'linkmisr.whatsnew'

function readSeen(userId: string): string | null {
  try {
    return localStorage.getItem(`${SEEN_KEY}.${userId}`)
  } catch {
    return null
  }
}

function writeSeen(userId: string, at: string) {
  try {
    localStorage.setItem(`${SEEN_KEY}.${userId}`, at)
  } catch {
    /* private mode — it just shows again next time */
  }
}

async function fetchUpdates() {
  const { data, error } = await supabase
    .from('app_updates')
    .select('*')
    .eq('is_published', true)
    .order('created_at', { ascending: false })
    .limit(10)
  if (error) throw error
  return (data ?? []) as AppUpdate[]
}

/**
 * What changed since this person last looked, shown once. The watermark is the
 * newest announcement they have been shown, kept per device: the HSE logins are
 * shared, and a phone belongs to one person even when the account does not.
 *
 * Someone opening the app on a new device sees only the latest note rather than
 * the whole history — a wall of old news on first run teaches people to dismiss
 * it without reading.
 */
export function WhatsNewDialog() {
  const { session, profile } = useAuth()
  const userId = session?.user.id ?? null
  const [dismissed, setDismissed] = useState(false)

  const { data } = useQuery({
    queryKey: ['app-updates'],
    queryFn: fetchUpdates,
    enabled: !!profile,
    staleTime: 5 * 60_000,
  })

  const seen = userId ? readSeen(userId) : null
  const unseen = !data
    ? []
    : seen === null
      ? data.slice(0, 1)
      : data.filter((u) => u.created_at > seen)

  // A first run with nothing to announce still sets the watermark, so the next
  // release is the first thing this person is ever shown.
  useEffect(() => {
    if (!userId || !data || data.length > 0) return
    if (readSeen(userId) === null) writeSeen(userId, new Date().toISOString())
  }, [userId, data])

  if (!profile || !userId || dismissed || unseen.length === 0) return null

  function close() {
    if (userId && unseen[0]) writeSeen(userId, unseen[0].created_at)
    setDismissed(true)
  }

  return (
    <Modal title={t.whatsNew.title} onClose={close}>
      <div className="space-y-4">
        {unseen.map((u) => (
          <article key={u.id} className="rounded-xl bg-slate-50 p-4" dir="auto">
            <p className="font-bold text-slate-800">{u.title}</p>
            <p className="mt-0.5 text-xs font-semibold text-teal-700" dir="ltr">
              {formatDateOnly(u.released_on)}
            </p>
            {u.body && (
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                {u.body}
              </p>
            )}
          </article>
        ))}
        <button type="button" className={`${btnPrimary} w-full`} onClick={close}>
          {t.whatsNew.gotIt}
        </button>
      </div>
    </Modal>
  )
}
