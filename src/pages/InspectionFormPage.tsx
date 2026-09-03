import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { Json } from '../lib/database.types'
import type {
  AnswerResult,
  EquipmentAnswerInput,
  EquipmentChecklistItem,
  ProfileMember,
} from '../lib/domain'
import { useAuth } from '../auth/AuthProvider'
import { uploadInspectionPhoto } from '../lib/photos'
import { formatDateOnly, formatDateTime } from '../lib/format'
import { Card, Spinner, ErrorBox, Badge, btnPrimary, inputCls } from '../components/ui'
import { t, dbErrorMessage } from '../i18n/ar'

async function fetchEquipment(equipmentId: string) {
  const { data, error } = await supabase
    .from('equipment')
    .select('id, name, tag_number, location, area, frequency, inspection_mode')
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
  pass: boolean
  savedAt: string
  nextDue: string | null
}

/** People who share the signed-in login, if it is a shared account. */
async function fetchMembers(profileId: string): Promise<ProfileMember[]> {
  const { data, error } = await supabase
    .from('profile_members')
    .select('*')
    .eq('profile_id', profileId)
    .eq('is_active', true)
    .order('sort_order')
  if (error) throw error
  return (data ?? []) as ProfileMember[]
}

const WHO_KEY = 'linkmisr.inspector'

export function InspectionFormPage() {
  const { equipmentId } = useParams<{ equipmentId: string }>()
  const location = useLocation()
  const queryClient = useQueryClient()
  const { profile } = useAuth()
  // inspections may ONLY be opened from a real QR scan
  const viaScan = (location.state as { viaScan?: boolean } | null)?.viaScan === true

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['inspection-form', equipmentId],
    queryFn: () => fetchEquipment(equipmentId!),
    enabled: !!equipmentId && viaScan,
  })

  // simple mode
  const [result, setResult] = useState<'ok' | 'not_ok' | null>(null)
  // checklist mode
  const [answers, setAnswers] = useState<Record<string, AnswerResult>>({})
  const [itemNotes, setItemNotes] = useState<Record<string, string>>({})
  // shared
  const [note, setNote] = useState('')
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [outcome, setOutcome] = useState<SubmitOutcome | null>(null)

  // shared logins: remember this device's person, but keep it visible/changeable
  const membersQuery = useQuery({
    queryKey: ['profile-members', profile?.id],
    queryFn: () => fetchMembers(profile!.id),
    enabled: !!profile?.id,
  })
  const members = membersQuery.data ?? []
  const isShared = members.length > 0
  const [who, setWho] = useState<string>('')
  const [pickingWho, setPickingWho] = useState(false)

  useEffect(() => {
    if (!isShared) return
    const saved = localStorage.getItem(`${WHO_KEY}.${profile?.id ?? ''}`) ?? ''
    if (saved && members.some((m) => m.name === saved)) setWho(saved)
    else setPickingWho(true)
  }, [isShared, members, profile?.id])

  function chooseWho(name: string) {
    setWho(name)
    setPickingWho(false)
    try {
      localStorage.setItem(`${WHO_KEY}.${profile?.id ?? ''}`, name)
    } catch {
      /* private mode — the pick just won't persist */
    }
  }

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

  const allAnswered =
    !isChecklist || (data?.checklist.length ? data.checklist.every((it) => answers[it.id]) : false)

  async function onSubmit() {
    if (!data) return
    setSubmitError(null)
    setSubmitting(true)

    let rpcErr
    if (isChecklist) {
      const payload: EquipmentAnswerInput[] = data.checklist.map((it) => ({
        equipment_checklist_item_id: it.id,
        item_text_snapshot: it.item_text,
        result: answers[it.id],
        note: itemNotes[it.id]?.trim() || undefined,
      }))
      ;({ error: rpcErr } = await supabase.rpc('fn_submit_equipment_inspection', {
        p_equipment_id: data.equipment.id,
        p_answers: payload as unknown as Json,
        p_note: note.trim() || undefined,
        p_photo_url: photoUrl ?? undefined,
        p_inspector_name: who || undefined,
      }))
    } else {
      ;({ error: rpcErr } = await supabase.rpc('fn_submit_equipment_inspection', {
        p_equipment_id: data.equipment.id,
        p_result: result ?? undefined,
        p_note: note.trim() || undefined,
        p_photo_url: photoUrl ?? undefined,
        p_inspector_name: who || undefined,
      }))
    }

    if (rpcErr) {
      setSubmitting(false)
      setSubmitError(dbErrorMessage(rpcErr))
      return
    }

    const { data: updated } = await supabase
      .from('equipment')
      .select('next_due_date')
      .eq('id', data.equipment.id)
      .maybeSingle()

    await queryClient.invalidateQueries({ queryKey: ['dashboard-counts'] })
    await queryClient.invalidateQueries({ queryKey: ['equipment-list'] })
    await queryClient.invalidateQueries({ queryKey: ['equipment-detail'] })
    await queryClient.invalidateQueries({ queryKey: ['daily-report'] })

    const pass = isChecklist ? !data.checklist.some((it) => answers[it.id] === 'not_ok') : result === 'ok'
    setSubmitting(false)
    setOutcome({ pass, savedAt: new Date().toISOString(), nextDue: updated?.next_due_date ?? null })
  }

  if (!viaScan) return <Navigate to="/scan" replace />
  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  const { equipment, checklist } = data

  if (outcome) {
    const pass = outcome.pass
    return (
      <div className="space-y-4">
        <Card className={pass ? 'border-emerald-300 bg-emerald-50' : 'border-red-300 bg-red-50'}>
          <div className="flex flex-col items-center gap-2 py-4 text-center">
            <div
              className={`flex h-16 w-16 items-center justify-center rounded-full text-white ${
                pass ? 'bg-emerald-600' : 'bg-red-600'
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
            <p className="text-sm font-semibold text-slate-600">
              {equipment.name} · {equipment.tag_number}
            </p>
            <p className="text-sm text-slate-600">
              {t.inspection.savedAt}: <b>{formatDateTime(outcome.savedAt)}</b>
            </p>
            {outcome.nextDue && (
              <p className="text-sm text-slate-600">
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
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-teal-700 px-4 py-2.5 font-bold text-teal-700"
          >
            {t.inspection.scanAnother}
          </Link>
        </div>
      </div>
    )
  }

  const submitDisabled =
    submitting || uploading || (isShared && !who) || (isChecklist ? !allAnswered : !result)

  return (
    <div className="space-y-4">
      {isShared &&
        (pickingWho || !who ? (
          <Card>
            <p className="mb-3 text-sm font-bold text-slate-700">{t.inspection.whoIsInspecting}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => chooseWho(m.name)}
                  className={`rounded-xl border-2 px-4 py-3 text-start font-bold transition active:scale-[0.98] ${
                    who === m.name
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {m.name}
                </button>
              ))}
            </div>
          </Card>
        ) : (
          <div className="flex items-center gap-2 rounded-2xl border border-teal-100 bg-teal-50 px-4 py-2.5">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 text-teal-700">
              <path d="M20 21a8 8 0 1 0-16 0M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
            </svg>
            <p className="flex-1 text-sm text-teal-900">
              {t.inspection.inspectingAs}: <b>{who}</b>
            </p>
            <button
              type="button"
              onClick={() => setPickingWho(true)}
              className="text-sm font-bold text-teal-700 underline underline-offset-2"
            >
              {t.inspection.change}
            </button>
          </div>
        ))}

      <Card>
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-lg font-extrabold text-slate-800">{equipment.name}</p>
            <p className="font-mono text-sm font-bold text-teal-700" dir="ltr">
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

      {isChecklist ? (
        <>
          <h2 className="text-base font-bold text-slate-700">{t.equipment.checklistItems}</h2>
          <div className="space-y-3">
            {checklist.map((item, idx) => (
              <Card key={item.id} className="space-y-2">
                <div className="flex items-start gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-600">
                    {idx + 1}
                  </span>
                  <p className="flex-1 font-semibold text-slate-800">{item.item_text}</p>
                </div>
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
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : tone === 'red'
                          ? 'border-red-600 bg-red-600 text-white'
                          : 'border-slate-500 bg-slate-500 text-white'
                    return (
                      <button
                        type="button"
                        key={val}
                        onClick={() => setAnswers((a) => ({ ...a, [item.id]: val }))}
                        className={`rounded-xl border-2 py-2.5 text-sm font-bold transition ${
                          active ? activeCls : 'border-slate-200 bg-white text-slate-600'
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
              </Card>
            ))}
          </div>
        </>
      ) : (
        <>
          <h2 className="text-base font-bold text-slate-700">{t.inspection.condition}</h2>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setResult('ok')}
              className={`flex flex-col items-center gap-2 rounded-2xl border-4 px-4 py-8 text-xl font-extrabold transition active:scale-[0.97] ${
                result === 'ok'
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 bg-white text-slate-600'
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
                  ? 'border-red-600 bg-red-600 text-white'
                  : 'border-slate-200 bg-white text-slate-600'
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
        <textarea
          className={`${inputCls} min-h-20`}
          placeholder={t.inspection.generalNote}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        {photoUrl ? (
          <div className="flex items-center gap-3">
            <img src={photoUrl} alt="" className="h-20 w-20 rounded-lg border border-slate-200 object-cover" />
            <button type="button" className="text-sm font-bold text-red-600" onClick={() => setPhotoUrl(null)}>
              {t.inspection.removePhoto}
            </button>
          </div>
        ) : (
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-bold text-teal-700">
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
        <p className="text-center text-sm font-semibold text-slate-500">{t.inspection.incomplete}</p>
      )}
      {!isChecklist && !result && (
        <p className="text-center text-sm font-semibold text-slate-500">{t.inspection.pickCondition}</p>
      )}
    </div>
  )
}
