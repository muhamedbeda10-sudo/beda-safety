import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import { FACTORIES, type WorkPermit } from '../../lib/domain'
import { formatDateTime, riyadhLocalInput, riyadhLocalToIso, todayRiyadh } from '../../lib/format'
import { isMissingTable } from '../../lib/observations'
import {
  PERMIT_STATE_TONE,
  PERMIT_TYPES,
  PERMIT_TYPE_LABELS,
  permitState,
  type PermitType,
} from '../../lib/permits'
import {
  Badge,
  Card,
  ErrorBox,
  Field,
  PageHeader,
  Spinner,
  btnDanger,
  btnPrimary,
  btnSecondary,
  inputCls,
  selectCls,
} from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'

const FACTORY_KEY = 'linkmisr.ptw.factory'
const MAX_WINDOW_MS = 14 * 24 * 60 * 60 * 1000

interface FormState {
  issued_on: string
  permit_types: PermitType[]
  factory: string
  location: string
  work_description: string
  contractor: string
  performer: string
  workers_count: string
  issuer: string
  valid_from: string
  valid_to: string
  precautions: string
}

function rememberedFactory(): string {
  try {
    return localStorage.getItem(FACTORY_KEY) || FACTORIES[0]
  } catch {
    return FACTORIES[0]
  }
}

function toForm(p: WorkPermit | null, issuer: string): FormState {
  const now = Date.now()
  return {
    issued_on: p?.issued_on ?? todayRiyadh(),
    permit_types: (p?.permit_types as PermitType[]) ?? [],
    factory: p?.factory ?? rememberedFactory(),
    location: p?.location ?? '',
    work_description: p?.work_description ?? '',
    contractor: p?.contractor ?? '',
    performer: p?.performer ?? '',
    workers_count: p?.workers_count == null ? '' : String(p.workers_count),
    issuer: p?.issuer ?? issuer,
    // a new permit covers the next eight hours (one shift) unless changed
    valid_from: riyadhLocalInput(p?.valid_from ?? new Date(now).toISOString()),
    valid_to: riyadhLocalInput(p?.valid_to ?? new Date(now + 8 * 3600 * 1000).toISOString()),
    precautions: p?.precautions ?? '',
  }
}

async function fetchPermit(id: string): Promise<WorkPermit | null> {
  const { data, error } = await supabase.from('work_permits').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  return data as WorkPermit | null
}

/** Issue a permit, change it while open, then close or cancel it. */
export function PermitFormPage() {
  const { id } = useParams<{ id: string }>()
  const isNew = !id
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { can, isAdmin, memberName, profile } = useAuth()
  const canEdit = can('permits.edit')

  const query = useQuery({ queryKey: ['permit', id], queryFn: () => fetchPermit(id!), enabled: !isNew })
  const permit = query.data ?? null

  const [form, setForm] = useState<FormState | null>(
    isNew ? toForm(null, memberName ?? profile?.name ?? '') : null,
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [closing, setClosing] = useState<'closed' | 'cancelled' | null>(null)
  const [closeNote, setCloseNote] = useState('')

  useEffect(() => {
    if (!isNew && permit && !form) setForm(toForm(permit, ''))
  }, [isNew, permit, form])

  if (!isNew && query.isPending) return <Spinner />
  if (!isNew && query.error) {
    return (
      <ErrorBox
        message={isMissingTable(query.error) ? t.permits.pendingMigration : dbErrorMessage(query.error)}
        onRetry={() => void query.refetch()}
      />
    )
  }
  if (!isNew && !permit) return <ErrorBox message={t.permits.notFound} />
  if (!form) return <Spinner />

  const open = isNew || permit?.status === 'open'
  const readOnly = !canEdit || !open
  const st = permit ? permitState(permit) : null

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((f) => (f ? { ...f, [k]: v } : f))

  function toggleType(x: PermitType) {
    setForm((f) =>
      f
        ? {
            ...f,
            permit_types: f.permit_types.includes(x)
              ? f.permit_types.filter((y) => y !== x)
              : [...f.permit_types, x],
          }
        : f,
    )
  }

  async function refresh(savedId: string) {
    await qc.invalidateQueries({ queryKey: ['permits'] })
    await qc.invalidateQueries({ queryKey: ['permit', savedId] })
    await qc.invalidateQueries({ queryKey: ['dashboard-permits'] })
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!form || readOnly) return
    setError(null)
    if (form.permit_types.length === 0) return setError(t.permits.typeRequired)
    if (!form.work_description.trim()) return setError(t.permits.descriptionRequired)
    if (!form.valid_from || !form.valid_to) return setError(t.permits.windowRequired)
    const fromIso = riyadhLocalToIso(form.valid_from)
    const toIso = riyadhLocalToIso(form.valid_to)
    const span = new Date(toIso).getTime() - new Date(fromIso).getTime()
    if (span <= 0) return setError(t.permits.windowOrder)
    if (span > MAX_WINDOW_MS) return setError(t.permits.windowTooLong)
    const workers = form.workers_count.trim() ? Number(form.workers_count) : null
    if (workers !== null && (!Number.isInteger(workers) || workers < 1 || workers > 500)) {
      return setError(t.permits.workersInvalid)
    }

    const payload = {
      issued_on: form.issued_on,
      permit_types: form.permit_types,
      factory: form.factory,
      location: form.location.trim(),
      work_description: form.work_description.trim(),
      contractor: form.contractor.trim(),
      performer: form.performer.trim(),
      workers_count: workers,
      issuer: form.issuer.trim(),
      valid_from: fromIso,
      valid_to: toIso,
      precautions: form.precautions.trim(),
    }

    setSaving(true)
    const res = isNew
      ? await supabase.from('work_permits').insert(payload).select('id').single()
      : await supabase.from('work_permits').update(payload).eq('id', id!).select('id').single()
    setSaving(false)
    if (res.error || !res.data) {
      setError(
        res.error
          ? isMissingTable(res.error)
            ? t.permits.pendingMigration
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
    await refresh(res.data.id)
    navigate(`/permits/${res.data.id}`, { replace: true })
    if (!isNew) setForm(null)
  }

  async function setStatus(status: 'open' | 'closed' | 'cancelled', note = '') {
    if (!permit) return
    setError(null)
    setSaving(true)
    const { error: err } = await supabase
      .from('work_permits')
      .update({ status, close_note: status === 'open' ? '' : note.trim() })
      .eq('id', permit.id)
    setSaving(false)
    if (err) return setError(dbErrorMessage(err))
    setClosing(null)
    setCloseNote('')
    setForm(null)
    await refresh(permit.id)
  }

  async function remove() {
    if (!permit || !window.confirm(t.permits.deleteConfirm)) return
    setSaving(true)
    const { error: err } = await supabase.from('work_permits').delete().eq('id', permit.id)
    setSaving(false)
    if (err) return setError(dbErrorMessage(err))
    await qc.invalidateQueries({ queryKey: ['permits'] })
    navigate('/permits', { replace: true })
  }

  const ro = readOnly ? { disabled: true } : {}

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-4xl space-y-5">
      <PageHeader
        title={isNew ? t.permits.newTitle : permit!.permit_no}
        subtitle={isNew ? t.permits.numberAuto : t.permits.title}
        action={
          <Link to="/permits" className="text-sm font-bold text-accent">
            {t.common.back}
          </Link>
        }
      />

      {permit && st && (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={PERMIT_STATE_TONE[st]}>{t.permits.states[st]}</Badge>
            {st === 'expired' && <span className="text-sm font-semibold text-danger">{t.permits.expiredHint}</span>}
          </div>
          {permit.closed_at && (
            <p className="text-sm text-body">
              {permit.status === 'closed' ? t.permits.closedAt : t.permits.cancelledAt}:{' '}
              <b>{formatDateTime(permit.closed_at)}</b>
              {permit.close_note && (
                <>
                  {' '}· <span dir="auto">{permit.close_note}</span>
                </>
              )}
            </p>
          )}
          {canEdit && permit.status === 'open' && !closing && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btnPrimary} disabled={saving} onClick={() => setClosing('closed')}>
                {t.permits.close}
              </button>
              <button type="button" className={btnSecondary} disabled={saving} onClick={() => setClosing('cancelled')}>
                {t.permits.cancel}
              </button>
            </div>
          )}
          {closing && (
            <div className="space-y-2 rounded-xl border border-hair bg-sunken p-3">
              <Field label={closing === 'closed' ? t.permits.closeNote : t.permits.cancelNote}>
                <textarea
                  dir="auto"
                  className={`${inputCls} h-auto min-h-20 py-3`}
                  maxLength={1000}
                  value={closeNote}
                  placeholder={closing === 'closed' ? t.permits.closeNoteHint : t.permits.cancelNoteHint}
                  onChange={(e) => setCloseNote(e.target.value)}
                />
              </Field>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={closing === 'closed' ? btnPrimary : btnDanger}
                  disabled={saving || (closing === 'cancelled' && !closeNote.trim())}
                  onClick={() => void setStatus(closing, closeNote)}
                >
                  {closing === 'closed' ? t.permits.confirmClose : t.permits.confirmCancel}
                </button>
                <button type="button" className={btnSecondary} onClick={() => setClosing(null)}>
                  {t.common.cancel}
                </button>
              </div>
            </div>
          )}
          {isAdmin && permit.status !== 'open' && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btnSecondary} disabled={saving} onClick={() => void setStatus('open')}>
                {t.permits.reopen}
              </button>
            </div>
          )}
        </Card>
      )}

      <Card className="space-y-4">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-body">{t.permits.types} *</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {PERMIT_TYPES.map((x) => {
              const on = form.permit_types.includes(x)
              return (
                <label
                  key={x}
                  className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm font-semibold ${
                    on ? 'border-accent bg-brand-tint text-ink' : 'border-edge bg-surface text-body'
                  } ${readOnly ? 'cursor-default opacity-80' : ''}`}
                >
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-brand"
                    checked={on}
                    onChange={() => toggleType(x)}
                    {...ro}
                  />
                  {PERMIT_TYPE_LABELS[x]}
                </label>
              )
            })}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={t.permits.issuedOn}>
            <input type="date" required className={inputCls} value={form.issued_on} onChange={(e) => set('issued_on', e.target.value)} {...ro} />
          </Field>
          <Field label={t.obs.factory}>
            <select className={selectCls} value={form.factory} onChange={(e) => set('factory', e.target.value)} {...ro}>
              {[...FACTORIES, ...((FACTORIES as readonly string[]).includes(form.factory) || !form.factory ? [] : [form.factory])].map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.permits.location}>
            <input dir="auto" className={inputCls} maxLength={300} value={form.location} onChange={(e) => set('location', e.target.value)} {...ro} />
          </Field>
        </div>

        <Field label={`${t.permits.workDescription} *`}>
          <textarea
            dir="auto"
            required
            className={`${inputCls} h-auto min-h-24 py-3`}
            maxLength={2000}
            value={form.work_description}
            onChange={(e) => set('work_description', e.target.value)}
            {...ro}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t.permits.validFrom}>
            <input type="datetime-local" required className={inputCls} value={form.valid_from} onChange={(e) => set('valid_from', e.target.value)} {...ro} />
          </Field>
          <Field label={t.permits.validTo} hint={t.permits.windowHint}>
            <input type="datetime-local" required className={inputCls} value={form.valid_to} onChange={(e) => set('valid_to', e.target.value)} {...ro} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={t.permits.contractor}>
            <input dir="auto" className={inputCls} maxLength={200} value={form.contractor} onChange={(e) => set('contractor', e.target.value)} {...ro} />
          </Field>
          <Field label={t.permits.performer}>
            <input dir="auto" className={inputCls} maxLength={200} value={form.performer} onChange={(e) => set('performer', e.target.value)} {...ro} />
          </Field>
          <Field label={t.permits.workers}>
            <input type="number" min={1} max={500} inputMode="numeric" className={inputCls} value={form.workers_count} onChange={(e) => set('workers_count', e.target.value)} {...ro} />
          </Field>
          <Field label={t.permits.issuer}>
            <input dir="auto" className={inputCls} maxLength={200} value={form.issuer} onChange={(e) => set('issuer', e.target.value)} {...ro} />
          </Field>
        </div>

        <Field label={t.permits.precautions} hint={t.permits.precautionsHint}>
          <textarea
            dir="auto"
            className={`${inputCls} h-auto min-h-24 py-3`}
            maxLength={2000}
            value={form.precautions}
            onChange={(e) => set('precautions', e.target.value)}
            {...ro}
          />
        </Field>
      </Card>

      {error && <ErrorBox message={error} />}

      <div className="flex flex-wrap items-center justify-between gap-2">
        {!readOnly ? (
          <button type="submit" className={btnPrimary} disabled={saving}>
            {saving ? t.common.saving : isNew ? t.permits.issue : t.common.save}
          </button>
        ) : (
          <span />
        )}
        {isAdmin && permit && (
          <button type="button" className={btnDanger} disabled={saving} onClick={() => void remove()}>
            {t.common.delete}
          </button>
        )}
      </div>
    </form>
  )
}
