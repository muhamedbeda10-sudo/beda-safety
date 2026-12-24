import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { RiskAssessment } from '../../lib/domain'
import { riskState } from '../../lib/domain'
import { formatDateOnly, formatDateTime } from '../../lib/format'
import { ErrorBox, Field, Modal, btnPrimary, btnSecondary, inputCls } from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'

/** The names behind the steps of an assessment, by id. */
export async function fetchRiskNames(a: RiskAssessment): Promise<Record<string, string>> {
  const ids = [
    ...new Set([a.assessed_by, a.submitted_by, a.returned_by, a.approved_by, ...a.written_by]),
  ].filter((x): x is string => !!x)
  if (ids.length === 0) return {}
  const { data, error } = await supabase.from('profiles').select('id, name').in('id', ids)
  if (error) throw error
  return Object.fromEntries((data ?? []).map((p) => [p.id, p.name]))
}

/** Who started it, and whoever changed it since its last approval. */
export function riskWriters(
  a: Pick<RiskAssessment, 'assessed_by' | 'written_by'>,
  names: Record<string, string> | undefined,
): string {
  const ids = new Set([a.assessed_by, ...a.written_by])
  return [...ids].map((id) => id && names?.[id]).filter(Boolean).join('، ')
}

/**
 * Write, send, then approve or return: who did each step, and the one step this
 * person can take now. The database holds every rule; this shows them.
 */
export function RiskApproval({
  assessment: a,
  hasRows,
  mayEdit,
  mayApprove,
  own,
  unlocked,
  onUnlock,
  onDone,
}: {
  assessment: RiskAssessment
  hasRows: boolean
  mayEdit: boolean
  mayApprove: boolean
  /** this person wrote part of it */
  own: boolean
  unlocked: boolean
  onUnlock: () => void
  onDone: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [returning, setReturning] = useState(false)
  const state = riskState(a)

  const names = useQuery({
    queryKey: ['risk-names', a.assessed_by, a.submitted_by, a.returned_by, a.approved_by, a.written_by],
    queryFn: () => fetchRiskNames(a),
  })
  const name = (id: string | null) => (id && names.data?.[id]) || '—'

  async function run(call: PromiseLike<{ error: unknown }>): Promise<string | null> {
    setError(null)
    setBusy(true)
    const { error: err } = await call
    // read again either way: a refusal usually means somebody else was first
    await onDone()
    setBusy(false)
    const message = err ? dbErrorMessage(err) : null
    setError(message)
    return message
  }

  function send() {
    if (!window.confirm(t.risk.sendConfirm)) return
    void run(supabase.rpc('fn_submit_risk_assessment', { p_id: a.id }))
  }

  function approve() {
    if (!a.submitted_at || !window.confirm(t.risk.approveConfirm)) return
    void run(
      supabase.rpc('fn_approve_risk_assessment', { p_id: a.id, p_submitted_at: a.submitted_at }),
    )
  }

  function change() {
    const ask = state === 'approved' ? t.risk.changeApprovedConfirm : t.risk.changeSentConfirm
    if (window.confirm(ask)) onUnlock()
  }

  const steps = [
    { label: t.risk.writtenBy, who: riskWriters(a, names.data) || '—', at: formatDateOnly(a.assessed_on) },
    a.submitted_at && { label: t.risk.sentBy, who: name(a.submitted_by), at: formatDateTime(a.submitted_at) },
    a.approved_at && { label: t.risk.approvedBy, who: name(a.approved_by), at: formatDateTime(a.approved_at) },
  ].filter((x) => !!x)

  const canSend = mayEdit && (state === 'draft' || state === 'returned')
  const canDecide = mayApprove && state === 'sent' && !own
  const canChange = mayEdit && (state === 'sent' || state === 'approved') && !unlocked

  return (
    <div className="mt-3 space-y-3 border-t border-hair pt-3">
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
        {steps.map((s) => (
          <div key={s.label}>
            <dt className="text-mute">{s.label}</dt>
            <dd className="font-bold text-ink">
              <bdi>{s.who}</bdi>
            </dd>
            <dd className="text-mute">{s.at}</dd>
          </div>
        ))}
      </dl>

      {state === 'returned' && a.returned_at && (
        <div className="rounded-xl bg-danger-tint p-3 text-sm">
          <p className="font-bold text-danger">
            {t.risk.returnedBy} <bdi>{name(a.returned_by)}</bdi> · {formatDateTime(a.returned_at)}
          </p>
          <p className="mt-1 whitespace-pre-line text-ink" dir="auto">
            {a.return_note}
          </p>
        </div>
      )}

      {mayApprove && state === 'sent' && own && (
        <p className="text-sm text-mute">{t.risk.ownWork}</p>
      )}
      {unlocked && (state === 'sent' || state === 'approved') && (
        <p className="text-sm font-semibold text-warn">{t.risk.changing}</p>
      )}
      {error && !returning && <ErrorBox message={error} />}

      {(canSend || canDecide || canChange) && (
        <div className="flex flex-wrap gap-2">
          {canSend && (
            <button type="button" className={btnPrimary} disabled={busy || !hasRows} onClick={send}>
              {t.risk.send}
            </button>
          )}
          {canDecide && (
            <>
              <button type="button" className={btnPrimary} disabled={busy} onClick={approve}>
                {t.risk.approve}
              </button>
              <button
                type="button"
                className={btnSecondary}
                disabled={busy}
                onClick={() => setReturning(true)}
              >
                {t.risk.returnIt}
              </button>
            </>
          )}
          {canChange && (
            <button type="button" className={btnSecondary} disabled={busy} onClick={change}>
              {t.risk.change}
            </button>
          )}
        </div>
      )}

      {returning && (
        <ReturnModal
          busy={busy}
          onClose={() => setReturning(false)}
          onReturn={async (note) => {
            const failed = await run(
              supabase.rpc('fn_return_risk_assessment', {
                p_id: a.id,
                p_submitted_at: a.submitted_at ?? '',
                p_note: note,
              }),
            )
            if (!failed) setReturning(false)
          }}
          error={error}
        />
      )}
    </div>
  )
}

function ReturnModal({
  busy,
  error,
  onReturn,
  onClose,
}: {
  busy: boolean
  error: string | null
  onReturn: (note: string) => Promise<void>
  onClose: () => void
}) {
  const [note, setNote] = useState('')

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    void onReturn(note.trim())
  }

  return (
    <Modal title={t.risk.returnTitle} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label={t.risk.returnNote}>
          <textarea
            required
            autoFocus
            dir="auto"
            maxLength={1000}
            className={`${inputCls} min-h-28 py-3`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        {error && <ErrorBox message={error} />}
        <button type="submit" disabled={busy || !note.trim()} className={`${btnPrimary} w-full`}>
          {busy ? t.common.saving : t.risk.returnIt}
        </button>
      </form>
    </Modal>
  )
}
