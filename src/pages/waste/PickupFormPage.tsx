import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import { FACTORIES, type WasteCompany } from '../../lib/domain'
import { useLeaveGuard } from '../../lib/useLeaveGuard'
import { formatDateOnly, todayRiyadh } from '../../lib/format'
import {
  FORM_ORDER,
  MAX_FORMS,
  UNIT_LABEL,
  WASTE_TYPES,
  WASTE_UNITS,
  fetchCompanies,
  fetchPickup,
  licenceEnded,
  parseQuantity,
  signForms,
  uploadSignedForm,
  type Pickup,
} from '../../lib/waste'
import {
  Badge,
  Card,
  ErrorBox,
  Field,
  PageHeader,
  Spinner,
  btnDanger,
  btnPrimary,
  btnQuietDanger,
  btnSecondary,
  inputCls,
  selectCls,
} from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'

const FACTORY_KEY = 'linkmisr.waste.factory'

/** A picture already saved, or one chosen now and sent only with the save. */
type Picture = { path: string } | { file: File; preview: string }

interface FormState {
  picked_on: string
  factory: string
  carrier_id: string
  receiver_id: string
  vehicle_no: string
  driver_name: string
  manifest_no: string
  note: string
  licence_reason: string
  /** by kind of waste, as typed */
  lines: Record<string, { quantity: string; unit: string }>
  pictures: Picture[]
}

function toForm(p: Pickup | null): FormState {
  let factory: string = FACTORIES[0]
  try {
    factory = localStorage.getItem(FACTORY_KEY) || factory
  } catch {
    /* private mode */
  }
  return {
    picked_on: p?.picked_on ?? todayRiyadh(),
    factory: p?.factory ?? factory,
    carrier_id: p?.carrier_id ?? '',
    receiver_id: p?.receiver_id ?? '',
    vehicle_no: p?.vehicle_no ?? '',
    driver_name: p?.driver_name ?? '',
    manifest_no: p?.manifest_no ?? '',
    note: p?.note ?? '',
    licence_reason: p?.licence_reason ?? '',
    lines: Object.fromEntries(
      (p?.lines ?? []).map((l) => [l.waste_type, { quantity: String(l.quantity), unit: l.unit }]),
    ),
    pictures: (p?.signed_forms ?? []).map((path) => ({ path })),
  }
}

/** What was typed, checked: the quantities to save, or what is wrong with them. */
function readLines(lines: FormState['lines']) {
  const out: { waste_type: string; quantity: number; unit: string }[] = []
  for (const ty of WASTE_TYPES) {
    const l = lines[ty.key]
    if (!l?.quantity.trim()) continue
    const quantity = parseQuantity(l.quantity)
    if (quantity === null) return { problem: `${ty.en}: "${l.quantity}" ${t.waste.badQuantity}` }
    const unit = ty.key === 'clinic' ? 'kg' : l.unit
    if (!unit) return { problem: `${ty.en} ${t.waste.needUnit}` }
    out.push({ waste_type: ty.key, quantity, unit })
  }
  return out.length ? { lines: out } : { problem: t.waste.needQuantity }
}

function CompanySelect({
  value,
  saved,
  companies,
  role,
  empty,
  onChange,
  disabled,
}: {
  value: string
  /** the one on the saved record: it stays in the list after it is stopped */
  saved: string | null | undefined
  companies: WasteCompany[]
  role: 'is_carrier' | 'is_receiver'
  empty: string
  onChange: (id: string) => void
  disabled: boolean
}) {
  return (
    <select className={selectCls} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      <option value="">{empty}</option>
      {companies
        .filter((c) => (c.is_active && c[role]) || c.id === saved)
        .map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
    </select>
  )
}

/** Record a truck, correct it later, add its signed form, or cancel it. */
export function PickupFormPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { can } = useAuth()
  // a save that ends after the person left does not pull them back
  const open = useRef(true)
  useEffect(() => {
    open.current = true
    return () => {
      open.current = false
    }
  }, [])

  const query = useQuery({
    queryKey: ['waste', 'pickup', id],
    queryFn: () => fetchPickup(id!),
    enabled: !!id,
  })
  const companies = useQuery({ queryKey: ['waste', 'companies'], queryFn: fetchCompanies })

  if ((id && query.isPending) || companies.isPending) return <Spinner />
  const failed = (id && query.error) || companies.error
  if (failed && (!companies.data || (id && !query.data))) {
    return (
      <ErrorBox
        message={dbErrorMessage(failed)}
        onRetry={() => {
          if (id) void query.refetch()
          void companies.refetch()
        }}
      />
    )
  }
  if (id && !query.data) return <ErrorBox message={t.waste.notFound} />

  return (
    <PickupForm
      // a new version from the database starts the form again only after our own save
      key={id ?? 'new'}
      pickup={query.data ?? null}
      companies={companies.data ?? []}
      canEdit={can('waste.edit')}
      onSaved={async (savedId) => {
        await qc.invalidateQueries({ queryKey: ['waste'] })
        void qc.invalidateQueries({ queryKey: ['needs-a-look'] })
        if (!id && open.current) navigate(`/waste/${savedId}`, { replace: true })
      }}
    />
  )
}

function PickupForm({
  pickup: latest,
  companies,
  canEdit,
  onSaved,
}: {
  pickup: Pickup | null
  companies: WasteCompany[]
  canEdit: boolean
  onSaved: (id: string) => Promise<void>
}) {
  const today = todayRiyadh()
  // The version being changed. A newer one that arrives while the person types
  // does not replace it: the database then refuses the save and says so.
  const [pickup, setPickup] = useState(latest)
  const [form, setForm] = useState(() => toForm(latest))
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  // this opened form: it names a new pickup, and lets a save whose answer was
  // lost be sent again without passing for somebody else's change
  const [formId] = useState(() => crypto.randomUUID())
  // pictures sent by a save that then failed are not sent twice
  const uploaded = useRef(new Map<File, string>())
  const fileRef = useRef<HTMLInputElement>(null)

  if (!dirty && !saving && latest && latest.updated_at !== pickup?.updated_at) {
    setPickup(latest)
    setForm(toForm(latest))
  }

  const release = useLeaveGuard(dirty, t.waste.leave)

  const readOnly = !canEdit || !!pickup?.cancelled_at
  const carrier = companies.find((c) => c.id === form.carrier_id)
  const ended = !!carrier && !!form.picked_on && licenceEnded(carrier, form.picked_on)

  const savedPaths = form.pictures.flatMap((p) => ('path' in p ? [p.path] : []))
  const links = useQuery({
    queryKey: ['waste-forms', ...savedPaths],
    queryFn: () => signForms(savedPaths),
    enabled: savedPaths.length > 0,
    staleTime: 50 * 60 * 1000,
  })

  function set(part: Partial<FormState>) {
    setDirty(true)
    setForm((f) => ({ ...f, ...part }))
  }
  function setLine(type: string, part: Partial<{ quantity: string; unit: string }>) {
    const before = form.lines[type] ?? { quantity: '', unit: '' }
    set({ lines: { ...form.lines, [type]: { ...before, ...part } } })
  }

  function addPictures(files: File[]) {
    const room = MAX_FORMS - form.pictures.length
    set({
      pictures: [
        ...form.pictures,
        ...files.slice(0, room).map((file) => ({ file, preview: URL.createObjectURL(file) })),
      ],
    })
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (readOnly || saving) return
    setError(null)
    if (!form.picked_on || form.picked_on > today) return setError(t.waste.needDate)
    if (!form.carrier_id) return setError(t.waste.needCarrier)
    if (ended && !form.licence_reason.trim()) return setError(t.waste.needReason)
    const read = readLines(form.lines)
    if (!read.lines) return setError(read.problem)

    setSaving(true)
    const signed_forms: string[] = []
    try {
      for (const p of form.pictures) {
        if ('path' in p) {
          signed_forms.push(p.path)
          continue
        }
        const path = uploaded.current.get(p.file) ?? (await uploadSignedForm(p.file))
        uploaded.current.set(p.file, path)
        signed_forms.push(path)
      }
    } catch (err) {
      setSaving(false)
      const unreadable = err instanceof DOMException
      return setError(
        `${t.waste.pictureFailed}: ${unreadable ? t.waste.pictureUnreadable : dbErrorMessage(err)}`,
      )
    }

    const { data, error: err } = await supabase.rpc('fn_save_waste_pickup', {
      p_id: pickup?.id ?? formId,
      p_seen: pickup?.updated_at ?? null,
      p_pickup: {
        form_id: formId,
        picked_on: form.picked_on,
        factory: form.factory,
        carrier_id: form.carrier_id,
        receiver_id: form.receiver_id,
        vehicle_no: form.vehicle_no,
        driver_name: form.driver_name,
        manifest_no: form.manifest_no,
        note: form.note,
        // the database keeps or drops it, by the licence on that day
        licence_reason: form.licence_reason,
        signed_forms,
        lines: read.lines,
      },
    })
    if (err) {
      setSaving(false)
      return setError(dbErrorMessage(err))
    }
    try {
      localStorage.setItem(FACTORY_KEY, form.factory)
    } catch {
      /* private mode */
    }
    await release()
    setDirty(false)
    await onSaved(data)
    setSaving(false)
  }

  async function onCancelPickup() {
    if (!pickup) return
    setError(null)
    setSaving(true)
    const { error: err } = await supabase.rpc('fn_cancel_waste_pickup', {
      p_id: pickup.id,
      p_seen: pickup.updated_at,
      p_reason: cancelReason,
    })
    if (err) {
      setSaving(false)
      return setError(dbErrorMessage(err))
    }
    await release()
    setDirty(false)
    setCancelling(false)
    await onSaved(pickup.id)
    setSaving(false)
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-4xl space-y-5">
      <PageHeader
        title={pickup ? pickup.pickup_no : t.waste.newTitle}
        subtitle={pickup ? t.waste.title : t.waste.numberAuto}
        action={
          <Link to="/waste" className="inline-flex min-h-11 items-center px-2 text-sm font-bold text-accent">
            {t.common.back}
          </Link>
        }
      />

      {/* nothing can be typed while a save is on its way: it would be lost */}
      <fieldset disabled={saving} className="min-w-0 space-y-5">
      {pickup?.cancelled_at ? (
        <Card className="space-y-2">
          <Badge tone="slate">{t.waste.cancelled}</Badge>
          <p className="text-sm text-body" dir="auto">
            {pickup.cancel_reason}
          </p>
        </Card>
      ) : (
        pickup &&
        pickup.signed_forms.length === 0 && (
          <div>
            <Badge tone="amber">{t.waste.formMissing}</Badge>
          </div>
        )
      )}

      <Card className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={`${t.waste.pickedOn} *`}>
            <input
              type="date"
              max={today}
              className={inputCls}
              disabled={readOnly}
              value={form.picked_on}
              onChange={(e) => set({ picked_on: e.target.value })}
            />
          </Field>
          <Field label={`${t.waste.factory} *`}>
            <select className={selectCls} disabled={readOnly} value={form.factory} onChange={(e) => set({ factory: e.target.value })}>
              {FACTORIES.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label={`${t.waste.carrier} *`}
            hint={companies.some((c) => c.is_active && c.is_carrier) ? undefined : t.waste.noCarriers}
          >
            <CompanySelect
              role="is_carrier"
              companies={companies}
              value={form.carrier_id}
              saved={pickup?.carrier_id}
              empty={t.waste.chooseCarrier}
              disabled={readOnly}
              onChange={(carrier_id) => set({ carrier_id })}
            />
          </Field>
          <Field label={t.waste.receiver}>
            <CompanySelect
              role="is_receiver"
              companies={companies}
              value={form.receiver_id}
              saved={pickup?.receiver_id}
              empty={t.waste.noReceiver}
              disabled={readOnly}
              onChange={(receiver_id) => set({ receiver_id })}
            />
          </Field>
        </div>

        {ended && !readOnly && (
          <div className="hd-notice" data-tone="warning">
            <div className="flex-1 space-y-3">
              <p className="font-semibold">
                {t.waste.licenceEndedOn} {formatDateOnly(carrier.licence_expires_on!)}
              </p>
              <Field label={t.waste.licenceReason}>
                <textarea
                  dir="auto"
                  className={`${inputCls} h-auto min-h-20 py-3`}
                  maxLength={1000}
                  value={form.licence_reason}
                  onChange={(e) => set({ licence_reason: e.target.value })}
                />
              </Field>
            </div>
          </div>
        )}
        {pickup?.licence_reason && (readOnly || !ended) && (
          <p className="text-sm text-body">
            {t.waste.licenceReasonShown} <bdi>{pickup.licence_reason}</bdi>
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t.waste.vehicle}>
            <input dir="auto" className={inputCls} maxLength={60} disabled={readOnly} value={form.vehicle_no} onChange={(e) => set({ vehicle_no: e.target.value })} />
          </Field>
          <Field label={t.waste.driver}>
            <input dir="auto" className={inputCls} maxLength={200} disabled={readOnly} value={form.driver_name} onChange={(e) => set({ driver_name: e.target.value })} />
          </Field>
          <Field label={t.waste.manifest}>
            <input dir="auto" className={inputCls} maxLength={100} disabled={readOnly} value={form.manifest_no} onChange={(e) => set({ manifest_no: e.target.value })} />
          </Field>
        </div>
      </Card>

      <Card className="space-y-5">
        <div>
          <h2 className="hd-title-2 text-ink">{t.waste.quantities} *</h2>
          {!readOnly && <p className="text-sm text-mute">{t.waste.quantitiesHint}</p>}
        </div>
        {FORM_ORDER.map((group) => {
          // a record that can only be read shows what was on the truck, not the empty rows
          const types = WASTE_TYPES.filter((x) => x.form === group && (!readOnly || form.lines[x.key]))
          if (types.length === 0) return null
          return (
            <fieldset key={group}>
              <legend className="mb-2 text-sm font-bold text-ink">{t.waste.groups[group]}</legend>
              <div className="grid gap-x-8 gap-y-3 lg:grid-cols-2">
                {types.map((x) => {
                  const line = form.lines[x.key] ?? { quantity: '', unit: '' }
                  return (
                    <div key={x.key} className="grid grid-cols-[minmax(0,1fr)_6rem_7.5rem] items-center gap-2">
                      <label htmlFor={`q-${x.key}`} className="text-sm leading-tight text-body">
                        {x.en}
                        <span className="block text-mute">{x.ar}</span>
                      </label>
                      <input
                        id={`q-${x.key}`}
                        inputMode="decimal"
                        className={`${inputCls} text-end tabular-nums`}
                        maxLength={14}
                        disabled={readOnly}
                        value={line.quantity}
                        onChange={(e) => setLine(x.key, { quantity: e.target.value })}
                      />
                      <select
                        aria-label={`${t.waste.unit}, ${x.en}`}
                        className={selectCls}
                        disabled={readOnly || x.key === 'clinic'}
                        value={x.key === 'clinic' ? 'kg' : line.unit}
                        onChange={(e) => setLine(x.key, { unit: e.target.value })}
                      >
                        <option value="">{t.waste.unit}</option>
                        {WASTE_UNITS.map((u) => (
                          <option key={u} value={u}>
                            {UNIT_LABEL[u]}
                          </option>
                        ))}
                      </select>
                    </div>
                  )
                })}
              </div>
            </fieldset>
          )
        })}
      </Card>

      <Card className="space-y-3">
        <div>
          <h2 className="hd-title-2 text-ink">{t.waste.signedForm}</h2>
          {!readOnly && <p className="text-sm text-mute">{t.waste.signedFormHint}</p>}
        </div>
        {links.error && (
          <ErrorBox message={dbErrorMessage(links.error)} onRetry={() => void links.refetch()} />
        )}
        {form.pictures.length > 0 && (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {form.pictures.map((p, i) => {
              const src = 'path' in p ? links.data?.[p.path] : p.preview
              return (
                <li key={'path' in p ? p.path : p.preview} className="space-y-1">
                  {src ? (
                    <a href={src} target="_blank" rel="noreferrer">
                      <img
                        src={src}
                        alt={`${t.waste.pictureOf} ${i + 1}`}
                        className="aspect-[3/4] w-full rounded-xl border border-hair object-cover"
                      />
                    </a>
                  ) : (
                    <div className="skeleton aspect-[3/4] w-full rounded-xl" />
                  )}
                  {!readOnly && (
                    <button
                      type="button"
                      className={btnQuietDanger}
                      onClick={() => set({ pictures: form.pictures.filter((x) => x !== p) })}
                    >
                      {t.waste.removePicture}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {!readOnly && form.pictures.length < MAX_FORMS && (
          <>
            <button type="button" className={btnSecondary} onClick={() => fileRef.current?.click()}>
              {t.waste.addPicture}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                addPictures([...(e.target.files ?? [])])
                e.target.value = ''
              }}
            />
          </>
        )}
        <Field label={t.waste.note}>
          <textarea
            dir="auto"
            className={`${inputCls} h-auto min-h-20 py-3`}
            maxLength={1000}
            disabled={readOnly}
            value={form.note}
            onChange={(e) => set({ note: e.target.value })}
          />
        </Field>
      </Card>

      {cancelling && pickup && (
        <Card className="space-y-3">
          <Field label={t.waste.cancelWhy} hint={t.waste.cancelHint}>
            <textarea
              dir="auto"
              className={`${inputCls} h-auto min-h-20 py-3`}
              maxLength={1000}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnDanger} disabled={saving || !cancelReason.trim()} onClick={() => void onCancelPickup()}>
              {t.waste.confirmCancel}
            </button>
            <button type="button" className={btnSecondary} onClick={() => setCancelling(false)}>
              {t.waste.keep}
            </button>
          </div>
        </Card>
      )}

      {error && <ErrorBox message={error} />}

      {!readOnly && !cancelling && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="submit" className={btnPrimary} disabled={saving || (!!pickup && !dirty)}>
            {saving ? t.common.saving : pickup && !dirty ? t.waste.saved : t.waste.save}
          </button>
          {pickup && (
            <button type="button" className={btnQuietDanger} disabled={saving} onClick={() => setCancelling(true)}>
              {t.waste.cancel}
            </button>
          )}
        </div>
      )}
      </fieldset>
    </form>
  )
}
