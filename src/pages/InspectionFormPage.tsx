import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { uploadInspectionPhoto } from '../lib/photos'
import { formatDateOnly, formatDateTime } from '../lib/format'
import { Card, Spinner, ErrorBox, Badge, btnPrimary, inputCls } from '../components/ui'
import { t, dbErrorMessage } from '../i18n/ar'

type SimpleResult = 'ok' | 'not_ok'

async function fetchEquipment(equipmentId: string) {
  const { data, error } = await supabase
    .from('equipment')
    .select('id, name, tag_number, location, frequency')
    .eq('id', equipmentId)
    .eq('is_active', true)
    .maybeSingle()
  if (error) throw error
  if (!data) throw new Error(t.scan.notFound)
  return data
}

interface SubmitOutcome {
  result: SimpleResult
  savedAt: string
  nextDue: string | null
}

/**
 * Simple daily inspection: one OK / NOT OK status for the whole unit,
 * plus an optional note and photo. Saved server-side with the exact
 * timestamp via fn_submit_simple_inspection.
 */
export function InspectionFormPage() {
  const { equipmentId } = useParams<{ equipmentId: string }>()
  const queryClient = useQueryClient()

  const { data: equipment, isPending, error, refetch } = useQuery({
    queryKey: ['inspection-form', equipmentId],
    queryFn: () => fetchEquipment(equipmentId!),
    enabled: !!equipmentId,
  })

  const [result, setResult] = useState<SimpleResult | null>(null)
  const [note, setNote] = useState('')
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [outcome, setOutcome] = useState<SubmitOutcome | null>(null)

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

  async function onSubmit() {
    if (!equipment || !result) return
    setSubmitError(null)
    setSubmitting(true)

    const { error: rpcErr } = await supabase.rpc('fn_submit_simple_inspection', {
      p_equipment_id: equipment.id,
      p_result: result,
      p_note: note.trim() || undefined,
      p_photo_url: photoUrl ?? undefined,
    })

    if (rpcErr) {
      setSubmitting(false)
      setSubmitError(dbErrorMessage(rpcErr))
      return
    }

    const { data: updated } = await supabase
      .from('equipment')
      .select('next_due_date')
      .eq('id', equipment.id)
      .maybeSingle()

    await queryClient.invalidateQueries({ queryKey: ['dashboard-counts'] })
    await queryClient.invalidateQueries({ queryKey: ['equipment-list'] })
    await queryClient.invalidateQueries({ queryKey: ['equipment-detail'] })
    setSubmitting(false)
    setOutcome({
      result,
      savedAt: new Date().toISOString(),
      nextDue: updated?.next_due_date ?? null,
    })
  }

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  if (outcome) {
    const pass = outcome.result === 'ok'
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
            <p className="text-lg font-extrabold">
              {pass ? t.inspection.ok : t.inspection.notOk}
            </p>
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

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-lg font-extrabold text-slate-800">{equipment.name}</p>
            <p className="font-mono text-sm font-bold text-teal-700" dir="ltr">
              {equipment.tag_number}
            </p>
          </div>
          <Badge tone="teal">{equipment.location}</Badge>
        </div>
      </Card>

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

      <Card className="space-y-3">
        <textarea
          className={`${inputCls} min-h-20`}
          placeholder={t.common.notePlaceholder}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        {photoUrl ? (
          <div className="flex items-center gap-3">
            <img
              src={photoUrl}
              alt=""
              className="h-20 w-20 rounded-lg border border-slate-200 object-cover"
            />
            <button
              type="button"
              className="text-sm font-bold text-red-600"
              onClick={() => setPhotoUrl(null)}
            >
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
        disabled={submitting || uploading || !result}
        className={`${btnPrimary} w-full py-3.5 text-lg`}
      >
        {submitting ? t.common.saving : t.inspection.submit}
      </button>
      {!result && (
        <p className="text-center text-sm font-semibold text-slate-500">
          {t.inspection.pickCondition}
        </p>
      )}
    </div>
  )
}
