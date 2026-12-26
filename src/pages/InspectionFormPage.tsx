import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { Json } from '../lib/database.types'
import type { AnswerResult, Equipment, EquipmentAnswerInput, EquipmentChecklistItem } from '../lib/domain'
import type { Afterwards } from './ScanPage'
import { forgetPending, keepPending, readPending, wasRefused } from '../lib/pendingInspection'
import { readingOutOfRange } from '../lib/domain'
import { useAuth } from '../auth/AuthProvider'
import { OutOfServiceNote } from '../components/OutOfServiceNote'
import { uploadInspectionPhoto } from '../lib/photos'
import { formatDateOnly, formatDateTime, formatTime, todayRiyadh } from '../lib/format'
import { Card, Spinner, ErrorBox, btnPrimary, btnSecondary, inputCls } from '../components/ui'
import { t, dbErrorMessage } from '../i18n/ar'

async function fetchEquipment(equipmentId: string) {
  const { data, error } = await supabase
    .from('equipment')
    .select('id, name, tag_number, location, area, frequency, inspection_mode, category, out_of_service_at, out_of_service_reason')
    .eq('id', equipmentId)
    .eq('is_active', true)
    .maybeSingle()
  if (error) throw error
  if (!data) throw new Error(t.scan.notFound)

  let checklist: EquipmentChecklistItem[] = []
  if (data.inspection_mode === 'checklist') {
    const { data: items, error: cErr } = await supabase
      .from('equipment_checklist_items')
      .select('*')
      .eq('equipment_id', equipmentId)
      .eq('is_active', true)
      .order('sort_order')
    if (cErr) throw cErr
    checklist = (items ?? []) as EquipmentChecklistItem[]
  }
  return { equipment: data, checklist }
}

interface SubmitOutcome {
  unit: Pick<Equipment, 'id' | 'name' | 'tag_number' | 'category' | 'location' | 'area'>
  pass: boolean
  savedAt: string
  nextDue: string | null
  /** a wire only: whether it was and is out of service */
  wasOut: boolean
  /** null: the check was saved, but the answer about the wire never came back */
  isOut: boolean | null
  /** the items answered Not OK, in the words of the list, and what was wrong */
  failed: { text: string; why: string }[]
}

/** Scans whose round was sent: going Back to one of them does not open a second round. */
const sent = new Set<string>()

export function InspectionFormPage() {
  const { equipmentId } = useParams<{ equipmentId: string }>()
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { memberName, profile, can } = useAuth()
  // inspections may ONLY be opened from a real QR scan
  const state = location.state as { viaScan?: boolean; outcome?: SubmitOutcome } | null
  const viaScan = state?.viaScan === true
  // kept with the page's place in the history: coming Back from an observation
  // shows the result again, not an empty form
  const outcome = state?.outcome ?? null
  const [used] = useState(() => !outcome && sent.has(location.key))
  // a save that ends after the person left this scan does not pull them back
  const here = useRef<string | null>(null)
  useEffect(() => {
    here.current = location.key
    return () => {
      here.current = null
    }
  }, [location.key])

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['inspection-form', equipmentId],
    // never from memory: the unit may have been rejected a moment ago
    gcTime: 0,
    queryFn: () => fetchEquipment(equipmentId!),
    enabled: !!equipmentId && viaScan,
  })

  // On a shared login the person is fixed by the password they signed in with.
  const who = memberName ?? ''
  const pendingKey = `${equipmentId}.${profile?.id ?? ''}.${who}`
  // a save whose answer never came back: the form opens as it was sent
  const [kept] = useState(() => (viaScan && !outcome ? readPending(pendingKey, todayRiyadh()) : null))
  /** The same id with every press, so that pressing again records nothing twice. */
  const [requestId, setRequestId] = useState(() => kept?.requestId ?? crypto.randomUUID())
  /** When it was sent, while nobody knows whether it was recorded: nothing changes until then. */
  const [unsure, setUnsure] = useState<string | null>(kept?.sentAt ?? null)

  // simple mode
  const [result, setResult] = useState<'ok' | 'not_ok' | null>(kept?.form.result ?? null)
  // checklist mode
  const [answers, setAnswers] = useState<Record<string, AnswerResult>>(kept?.form.answers ?? {})
  const [itemNotes, setItemNotes] = useState<Record<string, string>>(kept?.form.itemNotes ?? {})
  // reading items: the number / date / text typed in
  const [values, setValues] = useState<Record<string, string>>(kept?.form.values ?? {})
  // shared
  const [note, setNote] = useState(kept?.form.note ?? '')
  const [photoUrl, setPhotoUrl] = useState<string | null>(kept?.form.photoUrl ?? null)
  const [uploading, setUploading] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // a long list hides what is said at its ends
  const told = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (submitError) told.current?.scrollIntoView({ block: 'center' })
    else if (unsure) window.scrollTo(0, 0)
  }, [submitError, unsure])

  const isChecklist = data?.equipment.inspection_mode === 'checklist'

  async function onPhotoSelected(file: File | undefined) {
    if (!file) return
    setUploading(true)
    setSubmitError(null)
    try {
      setPhotoUrl(await uploadInspectionPhoto(file))
    } catch (err) {
      setSubmitError(dbErrorMessage(err))
    } finally {
      setUploading(false)
    }
  }

  const isCheck = (it: EquipmentChecklistItem) => (it.kind ?? 'check') === 'check'
  /** a dated thing that is not there has no date to write */
  const missing = (it: EquipmentChecklistItem) => it.kind === 'date' && answers[it.id] === 'not_ok'
  // numbers and dates must be filled in; a text note may stay empty
  const required = (data?.checklist ?? []).filter((it) => it.kind !== 'text')
  const answered = required.filter((it) =>
    isCheck(it) || missing(it) ? answers[it.id] : !!values[it.id]?.trim(),
  ).length
  const allAnswered = !isChecklist || (!!data?.checklist.length && answered === required.length)

  const today = todayRiyadh()
  /** What the server will make of a reading, shown before saving. */
  function readingFails(it: EquipmentChecklistItem) {
    if (missing(it)) return true
    const v = values[it.id]?.trim()
    if (!v) return false
    if (it.kind === 'number') return readingOutOfRange(v, it.min_value, it.max_value)
    if (it.kind === 'date') return v < today
    return false
  }
  /** Said in the observation that may be raised from the item. */
  function whatIsWrong(it: EquipmentChecklistItem) {
    if (isCheck(it)) return itemNotes[it.id]?.trim() ?? ''
    if (missing(it)) return t.inspection.findingMissing
    const v = values[it.id]?.trim() ?? ''
    return it.kind === 'date' ? `${t.inspection.findingExpired} ${v}` : `${v} ${it.unit ?? ''}`.trim()
  }
  const willFail = isChecklist
    ? (data?.checklist ?? []).some((it) => (isCheck(it) ? answers[it.id] === 'not_ok' : readingFails(it)))
    : result === 'not_ok'
  const NUMBER_RE = /^-?\d+([.,]\d+)?$/
  const badNumber = (it: EquipmentChecklistItem) =>
    it.kind === 'number' && !!values[it.id]?.trim() && !NUMBER_RE.test(values[it.id].trim())
  const anyBadNumber = isChecklist && (data?.checklist ?? []).some(badNumber)
  const isWire = data?.equipment.category === 'wire'
  const reasonMissing = isWire && willFail && !note.trim()
  /** These end on their result: what was wrong, the wire's state, the area's observation. */
  const staysOnResult = (pass: boolean) => !pass || isWire || data?.equipment.category === 'department'

  async function onSubmit() {
    if (!data) return
    setSubmitError(null)
    setSubmitting(true)
    sent.add(location.key)

    const payload: EquipmentAnswerInput[] = data.checklist.map((it) =>
      isCheck(it)
        ? {
            equipment_checklist_item_id: it.id,
            item_text_snapshot: it.item_text,
            result: answers[it.id],
            note: itemNotes[it.id]?.trim() || undefined,
          }
        : {
            equipment_checklist_item_id: it.id,
            item_text_snapshot: it.item_text,
            // the server judges a reading; this is only a placeholder, but for a
            // dated thing that is not there
            result: missing(it) ? 'not_ok' : 'na',
            value: missing(it) ? undefined : values[it.id]?.trim() || undefined,
          },
    )
    const sentAt = unsure ?? new Date().toISOString()
    keepPending(pendingKey, {
      requestId,
      sentAt,
      form: { result, answers, itemNotes, values, note, photoUrl },
    })
    // a line that hangs is a line that dropped
    const stop = new AbortController()
    const timer = setTimeout(() => stop.abort(), 25_000)
    const {
      data: newId,
      error: rpcErr,
      status,
    } = await supabase
      .rpc('fn_submit_inspection_once', {
        p_request_id: requestId,
        p_equipment_id: data.equipment.id,
        ...(isChecklist ? { p_answers: payload as unknown as Json } : { p_result: result ?? undefined }),
        p_note: note.trim() || undefined,
        p_photo_url: photoUrl ?? undefined,
        p_inspector_name: who || undefined,
      })
      .abortSignal(stop.signal)
    clearTimeout(timer)

    if (rpcErr) {
      sent.delete(location.key)
      setSubmitting(false)
      if (wasRefused(status, rpcErr.code, !!unsure)) {
        // the database said no: nothing was recorded, and the form is free again
        forgetPending(pendingKey)
        setRequestId(crypto.randomUUID())
        setUnsure(null)
        setSubmitError(dbErrorMessage(rpcErr))
      } else {
        setUnsure(sentAt)
        // an answer that settles nothing is still told, such as a sign-in that ran out
        if (status >= 400) setSubmitError(dbErrorMessage(rpcErr))
      }
      return
    }

    // it is recorded; what is read back for the result may not hold it up
    const enough = new AbortController()
    const readTimer = setTimeout(() => enough.abort(), 8_000)
    const [{ data: updated }, { data: saved }] = await Promise.all([
      supabase.from('equipment').select('next_due_date, out_of_service_at').eq('id', data.equipment.id).abortSignal(enough.signal).maybeSingle(),
      // the server has the last word on pass / fail once readings are judged
      newId
        ? supabase.from('inspections').select('overall_result').eq('id', newId).abortSignal(enough.signal).maybeSingle()
        : Promise.resolve({ data: null }),
    ])

    clearTimeout(readTimer)
    forgetPending(pendingKey)

    await queryClient.invalidateQueries({ queryKey: ['dashboard-counts'] })
    await queryClient.invalidateQueries({ queryKey: ['equipment-list'] })
    await queryClient.invalidateQueries({ queryKey: ['equipment-detail'] })
    await queryClient.invalidateQueries({ queryKey: ['daily-report'] })
    await queryClient.invalidateQueries({ queryKey: ['place-left'] })

    const pass = saved ? saved.overall_result === 'pass' : !willFail
    const { id, name, tag_number, category, location: factory, area } = data.equipment
    if (!staysOnResult(pass)) {
      if (here.current !== location.key) return
      const next: Afterwards = {
        saved: { tag_number, nextDue: updated?.next_due_date ?? null },
        last: id,
        place: { location: factory, area },
      }
      // in place of the form, so that Back does not open it again
      navigate('/scan', { replace: true, state: next })
      return
    }
    const shown: SubmitOutcome = {
      unit: { id, name, tag_number, category, location: factory, area },
      failed: isChecklist
        ? data.checklist
            .filter((it) => (isCheck(it) ? answers[it.id] === 'not_ok' : readingFails(it)))
            .map((it) => ({ text: it.item_text, why: whatIsWrong(it) }))
        : [],
      pass,
      savedAt: new Date().toISOString(),
      nextDue: updated?.next_due_date ?? null,
      wasOut: !!data.equipment.out_of_service_at,
      isOut: updated ? !!updated.out_of_service_at : null,
    }
    if (here.current !== location.key) return
    window.scrollTo(0, 0)
    // the button stays off: the result takes the place of the form a moment later
    navigate(location, { replace: true, state: { viaScan: true, outcome: shown } })
  }

  if (!viaScan || used) return <Navigate to="/scan" replace />
  if (outcome) {
    // from what was kept, whatever happened to the unit since
    const { pass, unit } = outcome
    return (
      <div className="space-y-4">
        <Card className={pass ? 'border-good-fill bg-good-tint' : 'border-danger-fill bg-danger-tint'}>
          <div className="flex flex-col items-center gap-2 py-4 text-center">
            <div
              className={`flex h-16 w-16 items-center justify-center rounded-full text-surface ${
                pass ? 'bg-good' : 'bg-danger'
              }`}
            >
              {pass ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="h-9 w-9">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="h-9 w-9">
                  <path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
                </svg>
              )}
            </div>
            <p className="text-lg font-extrabold">{pass ? t.inspection.resultPass : t.inspection.resultFail}</p>
            <p className="text-sm font-semibold text-body">
              {unit.name} · {unit.tag_number}
            </p>
            <p className="text-sm text-body">
              {t.inspection.savedAt}: <b>{formatDateTime(outcome.savedAt)}</b>
            </p>
            {unit.category === 'wire' && (!pass || outcome.wasOut || outcome.isOut !== false) && (
              <p className="font-bold text-ink">
                {!pass
                  ? t.outOfService.out
                  : outcome.isOut === null
                    ? t.outOfService.unknown
                    : outcome.isOut
                      ? t.outOfService.stays
                      : t.outOfService.back}
              </p>
            )}
            {outcome.nextDue && !outcome.isOut && (
              <p className="text-sm text-body">
                {t.inspection.nextDue}: <b>{formatDateOnly(outcome.nextDue)}</b>
              </p>
            )}
          </div>
        </Card>
        <div className="grid grid-cols-2 gap-3">
          <Link to="/" className={btnPrimary}>
            {t.inspection.backToHome}
          </Link>
          <Link
            to="/scan"
            state={{ last: unit.id, place: { location: unit.location, area: unit.area } } satisfies Afterwards}
            className={btnSecondary}
          >
            {t.inspection.scanAnother}
          </Link>
        </div>
        {outcome.failed.length > 0 && can('observations.edit') && (
          <Card className="p-0">
            <p className="px-4 pt-3 font-bold text-ink">{t.inspection.failedItems}</p>
            <ul className="divide-y divide-hair">
              {outcome.failed.map(({ text, why }, i) => (
                <li key={i}>
                  <Link
                    to={`/observations/new?equipment=${unit.id}`}
                    state={{ finding: why ? `${text}: ${why}` : text }}
                    className="flex min-h-14 items-center gap-3 px-4 py-3 transition hover:bg-sunken"
                  >
                    <span className="min-w-0 flex-1 text-sm text-body">
                      <bdi>{text}</bdi>
                      {why && (
                        <span className="block text-mute">
                          <bdi>{why}</bdi>
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-sm font-bold text-accent">{t.inspection.recordIt}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {unit.category === 'department' && can('observations.edit') && (
          <Link
            to={`/observations/new?equipment=${unit.id}`}
            className={`${btnSecondary} w-full`}
          >
            {t.bos.addObservation}
          </Link>
        )}
      </div>
    )
  }

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  const { equipment, checklist } = data

  // in doubt it can always be sent: the list may have changed since, and only the
  // server's answer frees the form
  const submitDisabled =
    submitting ||
    (!unsure && (uploading || reasonMissing || anyBadNumber || (isChecklist ? !allAnswered : !result)))
  /** What is left to do, said beside the button. */
  const left = unsure
    ? t.inspection.notConfirmed
    : isChecklist && !allAnswered
      ? `${answered} ${t.common.of} ${required.length} ${t.inspection.answered}`
      : !isChecklist && !result
        ? t.inspection.pickShort
        : reasonMissing
          ? t.inspection.rejectReasonMissing
          : anyBadNumber
            ? t.inspection.notANumber
            : isChecklist
              ? t.inspection.allAnswered
              : null

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-10 md:pb-0">
      <header>
        <h1 className="page-title" dir="ltr">
          {equipment.tag_number}
        </h1>
        <p className="mt-0.5 text-sm text-mute">
          <bdi>{equipment.name}</bdi>, <bdi>{[equipment.location, equipment.area].filter(Boolean).join(' ')}</bdi>
          {' · '}
          {t.frequency[equipment.frequency]}
        </p>
        {who && (
          <p className="mt-0.5 text-sm text-mute">
            {t.inspection.signedInAs}: <b className="text-ink">{who}</b>
          </p>
        )}
      </header>

      <OutOfServiceNote unit={equipment} canReturn={can('equipment.manage')} />

      {unsure && (
        <div role="alert" className="hd-notice text-warn" data-tone="warning">
          <div>
            <p className="font-semibold">{t.inspection.unsureTitle}</p>
            <p className="mt-1 text-sm text-body">
              {t.inspection.unsureSent} {formatTime(unsure)}. {t.inspection.unsure}
            </p>
          </div>
        </div>
      )}

      {/* what was sent stays as it was sent until its answer is known */}
      <fieldset disabled={submitting || !!unsure} className="min-w-0 space-y-4">
        {isChecklist ? (
          <Card className="p-0">
            <h2 className="sr-only">{t.equipment.checklistItems}</h2>
            <ol className="divide-y divide-hair">
              {checklist.map((item) => (
                <li key={item.id} className="space-y-2 px-4 py-3">
                  <p className="font-semibold text-ink" dir="auto">
                    {item.item_text}
                  </p>
                  {!isCheck(item) ? (
                    <ReadingInput
                      item={item}
                      value={values[item.id] ?? ''}
                      fails={readingFails(item)}
                      invalid={badNumber(item)}
                      missing={missing(item)}
                      onMissing={(on) =>
                        setAnswers(({ [item.id]: _, ...rest }) => (on ? { ...rest, [item.id]: 'not_ok' } : rest))
                      }
                      onChange={(v) => setValues((cur) => ({ ...cur, [item.id]: v }))}
                    />
                  ) : (
                    <>
                      <div role="group" aria-label={item.item_text} className="grid grid-cols-3 gap-2">
                        {(
                          [
                            ['ok', t.inspection.ok, 'border-good bg-good text-surface'],
                            ['not_ok', t.inspection.notOk, 'border-danger bg-danger text-surface'],
                            ['na', t.inspection.na, 'border-body bg-body text-surface'],
                          ] as const
                        ).map(([val, label, activeCls]) => (
                          <button
                            type="button"
                            key={val}
                            aria-pressed={answers[item.id] === val}
                            onClick={() => setAnswers((a) => ({ ...a, [item.id]: val }))}
                            className={`min-h-12 rounded-xl border text-sm font-bold transition ${
                              answers[item.id] === val ? activeCls : 'border-edge bg-surface text-ink'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      {answers[item.id] === 'not_ok' && (
                        <input
                          className={inputCls}
                          aria-label={`${t.common.notePlaceholder}: ${item.item_text}`}
                          placeholder={t.common.notePlaceholder}
                          value={itemNotes[item.id] ?? ''}
                          onChange={(e) => setItemNotes((n) => ({ ...n, [item.id]: e.target.value }))}
                        />
                      )}
                    </>
                  )}
                </li>
              ))}
            </ol>
          </Card>
        ) : (
          <>
            <h2 className="hd-title-2 text-ink">{t.inspection.condition}</h2>
            <div role="group" aria-label={t.inspection.condition} className="grid grid-cols-2 gap-3">
              {(
                [
                  ['ok', t.inspection.ok, 'border-good bg-good text-surface', 'm5 13 4 4L19 7'],
                  ['not_ok', t.inspection.notOk, 'border-danger bg-danger text-surface', 'M6 6l12 12M18 6 6 18'],
                ] as const
              ).map(([val, label, activeCls, path]) => (
                <button
                  key={val}
                  type="button"
                  aria-pressed={result === val}
                  onClick={() => setResult(val)}
                  className={`flex flex-col items-center gap-2 rounded-2xl border px-4 py-8 text-xl font-extrabold transition active:scale-[0.97] ${
                    result === val ? activeCls : 'border-edge bg-surface text-ink'
                  }`}
                >
                  <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="h-10 w-10">
                    <path strokeLinecap="round" strokeLinejoin="round" d={path} />
                  </svg>
                  {label}
                </button>
              ))}
            </div>
          </>
        )}

        <Card className="space-y-3">
          <label
            htmlFor="insp-note"
            className={isWire && willFail ? 'block text-sm font-bold text-danger' : 'sr-only'}
          >
            {isWire && willFail ? t.inspection.rejectReason : t.inspection.generalNote}
          </label>
          <textarea
            id="insp-note"
            className={`${inputCls} min-h-20 ${reasonMissing ? 'border-danger' : ''}`}
            placeholder={isWire && willFail ? t.inspection.rejectReasonHint : t.inspection.generalNote}
            aria-required={isWire && willFail}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />

          {photoUrl ? (
            <div className="flex items-center gap-3">
              <img src={photoUrl} alt="" className="h-20 w-20 rounded-lg border border-edge object-cover" />
              <button
                type="button"
                className="min-h-11 px-2 text-sm font-bold text-danger"
                onClick={() => setPhotoUrl(null)}
              >
                {t.inspection.removePhoto}
              </button>
            </div>
          ) : unsure ? null : (
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-bold text-accent">
              <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-6 w-6">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 8h3l2-3h6l2 3h3v11H4V8Zm8 9a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"
                />
              </svg>
              {uploading ? t.inspection.uploadingPhoto : t.inspection.addPhoto}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                disabled={uploading}
                onChange={(e) => void onPhotoSelected(e.target.files?.[0])}
              />
            </label>
          )}
        </Card>
      </fieldset>

      <div ref={told}>{submitError && <ErrorBox message={submitError} />}</div>

      {/* always in sight: on a phone it stands on the menu, which is 58px high */}
      <div className="fixed inset-x-0 bottom-[calc(58px+env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-3 border-t border-hair bg-surface px-4 py-2 md:sticky md:bottom-4 md:rounded-2xl md:border md:shadow-pop">
        <p role="status" className="min-w-0 flex-1 text-sm text-body">
          {left}
        </p>
        <button
          type="button"
          onClick={() => void onSubmit()}
          disabled={submitDisabled}
          className={`${btnPrimary} min-h-12 px-5`}
        >
          {submitting
            ? t.common.saving
            : unsure
              ? t.inspection.saveAgain
              : staysOnResult(!willFail)
                ? t.inspection.submit
                : t.inspection.saveAndNext}
        </button>
      </div>
    </div>
  )
}

/** A number, date or text reading, with its unit and limits beside it. */
function ReadingInput({
  item,
  value,
  fails,
  invalid,
  missing,
  onMissing,
  onChange,
}: {
  item: EquipmentChecklistItem
  value: string
  fails: boolean
  invalid: boolean
  /** a dated thing only: it is not there at all */
  missing: boolean
  onMissing: (on: boolean) => void
  onChange: (v: string) => void
}) {
  const limits =
    item.kind === 'number' && (item.min_value != null || item.max_value != null)
      ? `${t.inspection.allowed}: ${item.min_value ?? '…'} – ${item.max_value ?? '…'} ${item.unit ?? ''}`
      : null
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        {item.kind === 'text' ? (
          <input
            className={inputCls}
            aria-label={item.item_text}
            placeholder={t.inspection.readingTextHint}
            maxLength={500}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        ) : (
          <input
            type={item.kind === 'date' ? 'date' : 'text'}
            inputMode={item.kind === 'number' ? 'decimal' : undefined}
            dir="ltr"
            aria-label={item.item_text}
            aria-invalid={fails || invalid}
            className={`${inputCls} ${fails || invalid ? 'border-danger ring-1 ring-danger/40' : ''}`}
            value={missing ? '' : value}
            disabled={missing}
            onChange={(e) => onChange(e.target.value)}
          />
        )}
        {item.kind === 'date' && (
          <button
            type="button"
            aria-pressed={missing}
            onClick={() => onMissing(!missing)}
            className={`min-h-11 shrink-0 rounded-xl border-2 px-3 text-sm font-bold transition ${
              missing ? 'border-danger bg-danger text-surface' : 'border-edge bg-surface text-body'
            }`}
          >
            {t.inspection.missing}
          </button>
        )}
        {item.kind === 'number' && item.unit && (
          <span className="shrink-0 text-sm font-bold text-mute" dir="ltr">
            {item.unit}
          </span>
        )}
      </div>
      {limits && <p className="text-xs text-mute" dir="auto">{limits}</p>}
      {invalid && <p className="text-xs font-bold text-danger">{t.inspection.notANumber}</p>}
      {fails && (
        <p className="text-xs font-bold text-danger">
          {missing ? t.inspection.missingHint : item.kind === 'date' ? t.inspection.expired : t.inspection.outOfRange}
        </p>
      )}
    </div>
  )
}
