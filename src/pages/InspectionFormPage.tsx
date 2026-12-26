import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { Json } from '../lib/database.types'
import type { AnswerResult, Equipment, EquipmentAnswerInput, EquipmentChecklistItem } from '../lib/domain'
import { readingOutOfRange } from '../lib/domain'
import { useAuth } from '../auth/AuthProvider'
import { OutOfServiceNote } from '../components/OutOfServiceNote'
import { uploadInspectionPhoto } from '../lib/photos'
import { formatDateOnly, formatDateTime, todayRiyadh } from '../lib/format'
import { Card, Spinner, ErrorBox, Badge, btnPrimary, btnSecondary, inputCls } from '../components/ui'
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
  unit: Pick<Equipment, 'id' | 'name' | 'tag_number' | 'category'>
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
  const { memberName, can } = useAuth()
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

  // simple mode
  const [result, setResult] = useState<'ok' | 'not_ok' | null>(null)
  // checklist mode
  const [answers, setAnswers] = useState<Record<string, AnswerResult>>({})
  const [itemNotes, setItemNotes] = useState<Record<string, string>>({})
  // reading items: the number / date / text typed in
  const [values, setValues] = useState<Record<string, string>>({})
  // shared
  const [note, setNote] = useState('')
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // On a shared login the person is fixed by the password they signed in with.
  const who = memberName ?? ''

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
  const allAnswered =
    !isChecklist ||
    (data?.checklist.length
      ? data.checklist.every((it) =>
          isCheck(it) || missing(it) ? answers[it.id] : it.kind === 'text' || !!values[it.id]?.trim(),
        )
      : false)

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

  async function onSubmit() {
    if (!data) return
    setSubmitError(null)
    setSubmitting(true)
    sent.add(location.key)

    let rpcErr
    let newId: string | null = null
    if (isChecklist) {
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
      ;({ data: newId, error: rpcErr } = await supabase.rpc('fn_submit_equipment_inspection', {
        p_equipment_id: data.equipment.id,
        p_answers: payload as unknown as Json,
        p_note: note.trim() || undefined,
        p_photo_url: photoUrl ?? undefined,
        p_inspector_name: who || undefined,
      }))
    } else {
      ;({ data: newId, error: rpcErr } = await supabase.rpc('fn_submit_equipment_inspection', {
        p_equipment_id: data.equipment.id,
        p_result: result ?? undefined,
        p_note: note.trim() || undefined,
        p_photo_url: photoUrl ?? undefined,
        p_inspector_name: who || undefined,
      }))
    }

    if (rpcErr) {
      sent.delete(location.key)
      setSubmitting(false)
      setSubmitError(dbErrorMessage(rpcErr))
      return
    }

    const [{ data: updated }, { data: saved }] = await Promise.all([
      supabase.from('equipment').select('next_due_date, out_of_service_at').eq('id', data.equipment.id).maybeSingle(),
      // the server has the last word on pass / fail once readings are judged
      newId
        ? supabase.from('inspections').select('overall_result').eq('id', newId).maybeSingle()
        : Promise.resolve({ data: null }),
    ])

    await queryClient.invalidateQueries({ queryKey: ['dashboard-counts'] })
    await queryClient.invalidateQueries({ queryKey: ['equipment-list'] })
    await queryClient.invalidateQueries({ queryKey: ['equipment-detail'] })
    await queryClient.invalidateQueries({ queryKey: ['daily-report'] })

    const pass = saved ? saved.overall_result === 'pass' : !willFail
    const { id, name, tag_number, category } = data.equipment
    const shown: SubmitOutcome = {
      unit: { id, name, tag_number, category },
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

  const submitDisabled =
    submitting || uploading || reasonMissing || anyBadNumber || (isChecklist ? !allAnswered : !result)

  return (
    <div className="space-y-4">
      {who && (
        <div className="flex items-center gap-2 rounded-2xl border border-accent/20 bg-brand-tint px-4 py-2.5">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 text-accent">
            <path d="M20 21a8 8 0 1 0-16 0M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
          </svg>
          <p className="flex-1 text-sm text-accent">
            {t.inspection.signedInAs}: <b>{who}</b>
          </p>
        </div>
      )}

      <Card>
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-lg font-extrabold text-ink">{equipment.name}</p>
            <p className="font-mono text-sm font-bold text-accent" dir="ltr">
              {equipment.tag_number}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <Badge tone="teal">
              {equipment.location}
              {equipment.area ? ` · ${equipment.area}` : ''}
            </Badge>
            <Badge tone="slate">{t.frequency[equipment.frequency]}</Badge>
          </div>
        </div>
      </Card>

      <OutOfServiceNote unit={equipment} canReturn={can('equipment.manage')} />

      {isChecklist ? (
        <>
          <h2 className="hd-title-2 text-ink">{t.equipment.checklistItems}</h2>
          <div className="space-y-3">
            {checklist.map((item, idx) => (
              <Card key={item.id} className="space-y-2">
                <div className="flex items-start gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-raised text-xs font-bold text-body">
                    {idx + 1}
                  </span>
                  <p className="flex-1 font-semibold text-ink">{item.item_text}</p>
                </div>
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
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['ok', t.inspection.ok, 'emerald'],
                      ['not_ok', t.inspection.notOk, 'red'],
                      ['na', t.inspection.na, 'slate'],
                    ] as const
                  ).map(([val, label, tone]) => {
                    const active = answers[item.id] === val
                    const activeCls =
                      tone === 'emerald'
                        ? 'border-good bg-good text-surface'
                        : tone === 'red'
                          ? 'border-danger bg-danger text-surface'
                          : 'border-body bg-body text-surface'
                    return (
                      <button
                        type="button"
                        key={val}
                        onClick={() => setAnswers((a) => ({ ...a, [item.id]: val }))}
                        className={`min-h-11 rounded-xl border-2 py-2 text-sm font-bold transition ${
                          active ? activeCls : 'border-edge bg-surface text-body'
                        }`}
                      >
                        {label}
                      </button>
                    )
                  })}
                </div>
                {answers[item.id] === 'not_ok' && (
                  <input
                    className={inputCls}
                    placeholder={t.common.notePlaceholder}
                    value={itemNotes[item.id] ?? ''}
                    onChange={(e) => setItemNotes((n) => ({ ...n, [item.id]: e.target.value }))}
                  />
                )}
                </>
                )}
              </Card>
            ))}
          </div>
        </>
      ) : (
        <>
          <h2 className="hd-title-2 text-ink">{t.inspection.condition}</h2>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setResult('ok')}
              className={`flex flex-col items-center gap-2 rounded-2xl border-4 px-4 py-8 text-xl font-extrabold transition active:scale-[0.97] ${
                result === 'ok'
                  ? 'border-good bg-good text-surface'
                  : 'border-edge bg-surface text-body'
              }`}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="h-10 w-10">
                <path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" />
              </svg>
              {t.inspection.ok}
            </button>
            <button
              type="button"
              onClick={() => setResult('not_ok')}
              className={`flex flex-col items-center gap-2 rounded-2xl border-4 px-4 py-8 text-xl font-extrabold transition active:scale-[0.97] ${
                result === 'not_ok'
                  ? 'border-danger bg-danger text-surface'
                  : 'border-edge bg-surface text-body'
              }`}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="h-10 w-10">
                <path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
              </svg>
              {t.inspection.notOk}
            </button>
          </div>
        </>
      )}

      <Card className="space-y-3">
        {isWire && willFail && (
          <label htmlFor="insp-note" className="block text-sm font-bold text-danger">
            {t.inspection.rejectReason}
          </label>
        )}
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
            <button type="button" className="text-sm font-bold text-danger" onClick={() => setPhotoUrl(null)}>
              {t.inspection.removePhoto}
            </button>
          </div>
        ) : (
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-bold text-accent">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-6 w-6">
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

      {submitError && <ErrorBox message={submitError} />}

      <button
        type="button"
        onClick={() => void onSubmit()}
        disabled={submitDisabled}
        className={`${btnPrimary} w-full py-3.5 text-lg`}
      >
        {submitting ? t.common.saving : t.inspection.submit}
      </button>
      {isChecklist && !allAnswered && (
        <p className="text-center text-sm font-semibold text-mute">{t.inspection.incomplete}</p>
      )}
      {!isChecklist && !result && (
        <p className="text-center text-sm font-semibold text-mute">{t.inspection.pickCondition}</p>
      )}
      {reasonMissing && (
        <p className="text-center text-sm font-semibold text-danger">{t.inspection.rejectReasonMissing}</p>
      )}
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
