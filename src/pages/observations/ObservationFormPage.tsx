import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import {
  FACTORIES,
  OBS_MAX_PHOTOS,
  OBS_SHIFTS,
  type HseObservation,
  type ObsShift,
  type ObsStatus,
} from '../../lib/domain'
import { todayRiyadh } from '../../lib/format'
import {
  fetchObservation,
  isMissingTable,
  linesOf,
  removeObservationPhotos,
  uploadObservationPhoto,
  useSignedPhotos,
} from '../../lib/observations'
import {
  Card,
  ErrorBox,
  Field,
  PageHeader,
  SectionTitle,
  Spinner,
  btnPrimary,
  btnSecondary,
  inputCls,
  selectCls,
} from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'
import { ObsRiskMatrix } from './ObsRiskMatrix'

const FACTORY_KEY = 'linkmisr.obs.factory'
const textareaCls = `${inputCls} h-auto min-h-[96px] py-3 leading-relaxed`

function rememberedFactory(): string {
  try {
    const v = localStorage.getItem(FACTORY_KEY)
    return v && (FACTORIES as readonly string[]).includes(v) ? v : FACTORIES[0]
  } catch {
    return FACTORIES[0]
  }
}

interface FormState {
  observed_on: string
  shift: ObsShift
  factory: string
  location: string
  description: string
  immediate_action: string
  corrective_action: string
  likelihood: number
  severity: number
  responsible: string
  due_date: string
  distribution: string
  status: ObsStatus
  closed_on: string
  after_location: string
  after_description: string
  after_likelihood: number | null
  after_severity: number | null
  before_photos: string[]
  after_photos: string[]
}

function toForm(o: HseObservation | null): FormState {
  return {
    observed_on: o?.observed_on ?? todayRiyadh(),
    shift: (o?.shift as ObsShift) ?? 'first',
    factory: o?.factory ?? rememberedFactory(),
    location: o?.location ?? '',
    description: o?.description ?? '',
    immediate_action: o?.immediate_action ?? '',
    corrective_action: o?.corrective_action ?? '',
    likelihood: o?.likelihood ?? 2,
    severity: o?.severity ?? 2,
    responsible: o?.responsible ?? '',
    due_date: o?.due_date ?? '',
    distribution: (o?.distribution ?? []).join('\n'),
    status: (o?.status as ObsStatus) ?? 'open',
    closed_on: o?.closed_on ?? '',
    after_location: o?.after_location ?? '',
    after_description: o?.after_description ?? '',
    after_likelihood: o?.after_likelihood ?? null,
    after_severity: o?.after_severity ?? null,
    before_photos: o?.before_photos ?? [],
    after_photos: o?.after_photos ?? [],
  }
}

/** One side's photos: thumbnails, remove, and an add tile while there is room. */
function PhotoSlots({
  label,
  paths,
  onAdd,
  onRemove,
  busy,
}: {
  label: string
  paths: string[]
  onAdd: (files: File[]) => void
  onRemove: (path: string) => void
  busy: boolean
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const { data: urls } = useSignedPhotos(paths)
  const room = OBS_MAX_PHOTOS - paths.length

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-semibold text-body">{label}</span>
        <span className="text-xs text-faint">{t.obs.photoLimit(OBS_MAX_PHOTOS)}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {paths.map((p) => (
          <div key={p} className="relative aspect-[4/3] overflow-hidden rounded-xl border border-hair bg-raised">
            {urls?.[p] ? (
              <img src={urls[p]} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="skeleton h-full w-full" />
            )}
            <button
              type="button"
              onClick={() => onRemove(p)}
              aria-label={t.obs.removePhoto}
              title={t.obs.removePhoto}
              className="absolute end-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white hover:bg-danger hover:text-surface"
            >
              <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
                <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
              </svg>
            </button>
          </div>
        ))}
        {room > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-edge text-sm font-bold text-mute transition hover:border-accent hover:text-accent disabled:opacity-60"
          >
            {busy ? (
              <>
                <div className="h-6 w-6 animate-spin rounded-full border-[3px] border-brand border-t-transparent" />
                {t.obs.uploading}
              </>
            ) : (
              <>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-7 w-7" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 8a2 2 0 0 1 2-2h2l1.5-2h7L17 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8Zm9 9a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
                </svg>
                {t.obs.addPhoto}
              </>
            )}
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []).slice(0, room)
          e.target.value = ''
          if (files.length) onAdd(files)
        }}
      />
    </div>
  )
}

export function ObservationFormPage() {
  const { id } = useParams<{ id: string }>()
  const isNew = !id
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { profile, memberName } = useAuth()

  const query = useQuery({
    queryKey: ['observation', id],
    queryFn: () => fetchObservation(id!),
    enabled: !isNew,
  })

  // raised from a department walk-round (BOS): the department is linked and
  // pre-fills where the finding is
  const [params] = useSearchParams()
  const location = useLocation()
  const fromEquipment = isNew ? params.get('equipment') : null
  const dept = useQuery({
    queryKey: ['observation-department', fromEquipment],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('equipment')
        .select('id, name, location, area')
        .eq('id', fromEquipment!)
        .maybeSingle()
      if (error) throw error
      return data
    },
    enabled: !!fromEquipment,
  })
  const linkedId = isNew ? (dept.data?.id ?? null) : (query.data?.equipment_id ?? null)

  const [form, setForm] = useState<FormState | null>(() => {
    if (!isNew) return null
    // raised from an item answered Not OK: its words, to be completed
    const finding = (location.state as { finding?: string } | null)?.finding
    const blank = { ...toForm(null), description: finding ? `${finding}\n` : '' }
    // raised from a factory's gate: the factory is known
    const factory = FACTORIES.find((f) => f === params.get('factory'))
    return factory ? { ...blank, factory } : blank
  })
  const [prefilled, setPrefilled] = useState(false)
  const [busySide, setBusySide] = useState<'before' | 'after' | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // photos uploaded in this visit and not yet saved — removed if abandoned
  const fresh = useRef(new Set<string>())
  // saved photos the user took off — deleted from storage once the save lands
  const dropped = useRef(new Set<string>())

  useEffect(() => {
    if (!isNew && query.data && !form) setForm(toForm(query.data))
  }, [isNew, query.data, form])

  useEffect(() => {
    if (!isNew || prefilled || !dept.data) return
    const d = dept.data
    setForm((f) =>
      f
        ? {
            ...f,
            factory: d.location || f.factory,
            location: f.location || [d.name, d.area].filter(Boolean).join(' — '),
          }
        : f,
    )
    setPrefilled(true)
  }, [isNew, prefilled, dept.data])

  if (!isNew && query.isPending) return <Spinner />
  if (!isNew && query.error) {
    return (
      <ErrorBox
        message={isMissingTable(query.error) ? t.obs.pendingMigration : dbErrorMessage(query.error)}
        onRetry={() => void query.refetch()}
      />
    )
  }
  if (!isNew && !query.data) return <ErrorBox message={t.obs.notFound} />
  if (!form) return <Spinner />

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((f) => (f ? { ...f, [k]: v } : f))

  async function addPhotos(side: 'before' | 'after', files: File[]) {
    setError(null)
    setBusySide(side)
    try {
      for (const file of files) {
        const path = await uploadObservationPhoto(file)
        fresh.current.add(path)
        setForm((f) => {
          if (!f) return f
          const key = side === 'before' ? 'before_photos' : 'after_photos'
          return { ...f, [key]: [...f[key], path].slice(0, OBS_MAX_PHOTOS) }
        })
      }
    } catch (err) {
      setError(`${t.obs.photoFailed}: ${dbErrorMessage(err)}`)
    } finally {
      setBusySide(null)
    }
  }

  function removePhoto(side: 'before' | 'after', path: string) {
    if (fresh.current.has(path)) {
      fresh.current.delete(path)
      void removeObservationPhotos([path])
    } else {
      dropped.current.add(path)
    }
    setForm((f) => {
      if (!f) return f
      const key = side === 'before' ? 'before_photos' : 'after_photos'
      return { ...f, [key]: f[key].filter((p) => p !== path) }
    })
  }

  function cancel() {
    void removeObservationPhotos([...fresh.current])
    fresh.current.clear()
    navigate(isNew ? '/observations' : `/observations/${id}`)
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!form) return
    setError(null)

    const closing = form.status === 'closed'
    if (closing && !form.corrective_action.trim()) {
      setError(t.obs.closeNeedsCorrective)
      return
    }
    if (
      closing &&
      form.after_photos.length === 0 &&
      (isNew || query.data?.status !== 'closed') &&
      !window.confirm(t.obs.closeNoPhotoWarn)
    ) {
      return
    }

    const payload = {
      observed_on: form.observed_on,
      shift: form.shift,
      factory: form.factory,
      location: form.location.trim(),
      description: form.description.trim(),
      immediate_action: form.immediate_action.trim(),
      corrective_action: form.corrective_action.trim(),
      likelihood: form.likelihood,
      severity: form.severity,
      responsible: form.responsible.trim(),
      due_date: form.due_date || null,
      distribution: linesOf(form.distribution).slice(0, 20),
      status: form.status,
      closed_on: closing ? form.closed_on || todayRiyadh() : null,
      after_location: form.after_location.trim(),
      after_description: form.after_description.trim(),
      after_likelihood: form.after_likelihood,
      after_severity: form.after_severity,
      before_photos: form.before_photos,
      after_photos: form.after_photos,
    }

    setSaving(true)
    const res = isNew
      ? await supabase
          .from('hse_observations')
          .insert({
            ...payload,
            observer_name: memberName ?? profile?.name ?? '',
            equipment_id: linkedId,
          })
          .select('id')
          .single()
      : await supabase.from('hse_observations').update(payload).eq('id', id!).select('id').single()
    setSaving(false)

    if (res.error || !res.data) {
      setError(
        res.error
          ? isMissingTable(res.error)
            ? t.obs.pendingMigration
            : dbErrorMessage(res.error)
          : t.errors.generic,
      )
      return
    }

    try {
      localStorage.setItem(FACTORY_KEY, form.factory)
    } catch {
      /* private mode */
    }
    fresh.current.clear()
    void removeObservationPhotos([...dropped.current])
    dropped.current.clear()
    await qc.invalidateQueries({ queryKey: ['observations'] })
    await qc.invalidateQueries({ queryKey: ['observation', res.data.id] })
    await qc.invalidateQueries({ queryKey: ['dashboard-observations'] })
    navigate(`/observations/${res.data.id}`, { replace: true })
  }

  const closed = form.status === 'closed'

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        title={isNew ? t.obs.newTitle : t.obs.editTitle}
        subtitle={isNew ? t.obs.reportNoAuto : `${t.obs.reportNo} ${query.data?.report_no ?? ''}`}
        action={
          <Link to={isNew ? '/observations' : `/observations/${id}`} className="text-sm font-bold text-accent">
            {t.common.back}
          </Link>
        }
      />

      {linkedId && (dept.data || query.data) && (
        <p className="rounded-xl border border-accent/20 bg-brand-tint px-4 py-2.5 text-sm font-semibold text-accent">
          {t.bos.linkedObservation}
          {dept.data ? `: ${dept.data.name}` : ''}
        </p>
      )}

      {/* head of the sheet */}
      <Card>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={t.obs.date}>
            <input
              type="date"
              required
              className={inputCls}
              value={form.observed_on}
              max={todayRiyadh()}
              onChange={(e) => set('observed_on', e.target.value)}
            />
          </Field>
          <Field label={t.obs.shift}>
            <select className={selectCls} value={form.shift} onChange={(e) => set('shift', e.target.value as ObsShift)}>
              {OBS_SHIFTS.map((s) => (
                <option key={s} value={s}>
                  {t.obs.shifts[s]}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.obs.factory}>
            <select
              className={selectCls}
              value={form.factory}
              onChange={(e) => set('factory', e.target.value)}
              disabled={!isNew}
              title={!isNew ? t.obs.reportNo : undefined}
            >
              {(FACTORIES as readonly string[]).concat(
                (FACTORIES as readonly string[]).includes(form.factory) ? [] : [form.factory],
              ).map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.obs.status}>
            <div className="hd-segmented w-full [&>*]:flex-1">
              {(['open', 'closed'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={form.status === s}
                  onClick={() => set('status', s)}
                >
                  {s === 'open' ? t.obs.open : t.obs.closed}
                </button>
              ))}
            </div>
          </Field>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* BEFORE */}
        <Card className="space-y-4 border-t-4 border-t-danger-fill">
          <SectionTitle>{t.obs.before}</SectionTitle>
          <PhotoSlots
            label={t.obs.beforePhotos}
            paths={form.before_photos}
            busy={busySide === 'before'}
            onAdd={(f) => void addPhotos('before', f)}
            onRemove={(p) => removePhoto('before', p)}
          />
          <Field label={t.obs.location}>
            <input dir="auto" required className={inputCls} value={form.location} maxLength={300} onChange={(e) => set('location', e.target.value)} />
          </Field>
          <Field label={t.obs.description} hint={t.obs.descriptionHint}>
            <textarea dir="auto" required rows={4} maxLength={4000} className={textareaCls} value={form.description} onChange={(e) => set('description', e.target.value)} />
          </Field>
          <Field label={t.obs.immediateAction} hint={t.obs.immediateHint}>
            <textarea dir="auto" rows={3} maxLength={4000} className={textareaCls} value={form.immediate_action} onChange={(e) => set('immediate_action', e.target.value)} />
          </Field>
          <div>
            <span className="mb-2 block text-sm font-semibold text-body">{t.obs.risk}</span>
            <ObsRiskMatrix
              label={t.obs.risk}
              likelihood={form.likelihood}
              severity={form.severity}
              onChange={(l, s) => setForm((f) => (f ? { ...f, likelihood: l, severity: s } : f))}
            />
            <p className="mt-1 text-xs text-faint">{t.obs.matrixHint}</p>
          </div>
        </Card>

        {/* AFTER */}
        <Card className="space-y-4 border-t-4 border-t-good-fill">
          <SectionTitle>{t.obs.after}</SectionTitle>
          <PhotoSlots
            label={t.obs.afterPhotos}
            paths={form.after_photos}
            busy={busySide === 'after'}
            onAdd={(f) => void addPhotos('after', f)}
            onRemove={(p) => removePhoto('after', p)}
          />
          <Field label={t.obs.afterLocation} hint={t.obs.afterLocationHint}>
            <input dir="auto" className={inputCls} value={form.after_location} maxLength={300} onChange={(e) => set('after_location', e.target.value)} />
          </Field>
          <Field label={t.obs.afterDescription} hint={t.obs.afterDescriptionHint}>
            <textarea dir="auto" rows={3} maxLength={4000} className={textareaCls} value={form.after_description} onChange={(e) => set('after_description', e.target.value)} />
          </Field>
          <Field label={t.obs.correctiveAction} hint={t.obs.correctiveHint} error={closed && !form.corrective_action.trim() ? t.obs.closeNeedsCorrective : undefined}>
            <textarea dir="auto" rows={3} maxLength={4000} required={closed} className={textareaCls} value={form.corrective_action} onChange={(e) => set('corrective_action', e.target.value)} />
          </Field>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-semibold text-body">{t.obs.riskAfter}</span>
              {form.after_likelihood != null && (
                <button
                  type="button"
                  className="text-xs font-bold text-accent"
                  onClick={() => setForm((f) => (f ? { ...f, after_likelihood: null, after_severity: null } : f))}
                >
                  {t.obs.clearRating}
                </button>
              )}
            </div>
            <ObsRiskMatrix
              label={t.obs.riskAfter}
              likelihood={form.after_likelihood}
              severity={form.after_severity}
              onChange={(l, s) => setForm((f) => (f ? { ...f, after_likelihood: l, after_severity: s } : f))}
            />
            <p className="mt-1 text-xs text-faint">{t.obs.riskAfterHint}</p>
          </div>
          {closed && (
            <Field label={t.obs.closedOn}>
              <input
                type="date"
                className={inputCls}
                value={form.closed_on || todayRiyadh()}
                min={form.observed_on}
                max={todayRiyadh()}
                onChange={(e) => set('closed_on', e.target.value)}
              />
            </Field>
          )}
        </Card>
      </div>

      {/* who acts, who is told */}
      <Card>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label={t.obs.responsible} hint={t.obs.responsibleHint}>
            <input dir="auto" className={inputCls} value={form.responsible} maxLength={300} onChange={(e) => set('responsible', e.target.value)} />
          </Field>
          <Field label={t.obs.dueDate}>
            <input type="date" className={inputCls} value={form.due_date} min={form.observed_on} onChange={(e) => set('due_date', e.target.value)} />
          </Field>
          <Field label={t.obs.distribution} hint={t.obs.distributionHint}>
            <textarea dir="auto" rows={3} className={textareaCls} value={form.distribution} onChange={(e) => set('distribution', e.target.value)} />
          </Field>
        </div>
      </Card>

      {error && <ErrorBox message={error} />}

      <div className="sticky bottom-24 z-10 -mx-2 flex justify-end gap-3 rounded-2xl border border-hair bg-surface p-2 shadow-pop md:bottom-4">
        <button type="button" className={btnSecondary} onClick={cancel} disabled={saving}>
          {t.common.cancel}
        </button>
        <button type="submit" className={`${btnPrimary} min-w-32`} disabled={saving || busySide !== null}>
          {saving ? t.common.saving : t.common.save}
        </button>
      </div>
    </form>
  )
}
