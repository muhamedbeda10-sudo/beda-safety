import { useEffect, useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type {
  CheckKind,
  CheckTemplate,
  Equipment,
  EquipmentCategory,
  WireType,
  EquipmentChecklistItem,
  Frequency,
  InspectionMode,
} from '../lib/domain'
import {
  CATEGORY_FREQUENCY,
  CHECK_KINDS,
  STOCK_CHECKLISTS,
  startingChecklist,
  SWL_UNITS,
  readSwl,
  WIRE_TYPES,
  EQUIPMENT_CATEGORIES,
  EXT_TYPES,
  FACTORIES,
  FREQUENCIES,
  generateQrCode,
} from '../lib/domain'
import { parseQuantity } from '../lib/waste'
import { todayRiyadh, nextWeekdayOnOrAfter, nextMonthdaysOnOrAfter, weekdayOf } from '../lib/format'
import { Modal, Field, inputCls, btnPrimary, btnSecondary, ErrorBox, Spinner, selectCls } from './ui'
import { t, dbErrorMessage } from '../i18n/ar'

interface Props {
  existing?: Equipment
  onClose: () => void
  onSaved?: (id: string) => void
}

interface CheckRow {
  id?: string
  text: string
  kind: CheckKind
  unit: string
  /** kept as typed; parsed on save */
  min: string
  max: string
}

const blankRow = (): CheckRow => ({ text: '', kind: 'check', unit: '', min: '', max: '' })

const fromTemplate = (tpl: CheckTemplate): CheckRow => ({
  text: tpl.text,
  kind: tpl.kind ?? 'check',
  unit: tpl.unit ?? '',
  min: tpl.min == null ? '' : String(tpl.min),
  max: tpl.max == null ? '' : String(tpl.max),
})

const parseLimit = (v: string): number | null | 'bad' => {
  const x = v.trim().replace(',', '.')
  if (!x) return null
  return /^-?\d+(\.\d+)?$/.test(x) ? Number(x) : 'bad'
}

/** Default equipment type used for units registered from the app. */
async function fetchDefaultTypeId(): Promise<string> {
  const { data, error } = await supabase
    .from('equipment_types')
    .select('id, name')
    .eq('is_active', true)
    .order('created_at')
  if (error) throw error
  if (!data || data.length === 0) throw new Error(t.errors.generic)
  return (data.find((ty) => ty.name === 'معدة') ?? data[0]).id
}

async function fetchChecklist(equipmentId: string): Promise<EquipmentChecklistItem[]> {
  const { data, error } = await supabase
    .from('equipment_checklist_items')
    .select('*')
    .eq('equipment_id', equipmentId)
    .eq('is_active', true)
    .order('sort_order')
  if (error) throw error
  return (data ?? []) as EquipmentChecklistItem[]
}

/**
 * Register / edit an equipment unit: code + name + factory + how often it is
 * inspected + whether it is a one-tap OK/NOT-OK check or a per-item checklist.
 * The QR value is generated automatically on creation.
 */
export function EquipmentFormModal({ existing, onClose, onSaved }: Props) {
  const queryClient = useQueryClient()

  const typeQuery = useQuery({
    queryKey: ['default-equipment-type'],
    queryFn: fetchDefaultTypeId,
    enabled: !existing,
  })

  const checklistQuery = useQuery({
    queryKey: ['equipment-checklist', existing?.id],
    queryFn: () => fetchChecklist(existing!.id),
    enabled: !!existing,
  })

  const [tagNumber, setTagNumber] = useState(existing?.tag_number ?? '')
  const [name, setName] = useState(existing?.name ?? '')
  const [location, setLocation] = useState(existing?.location ?? FACTORIES[0])
  const [area, setArea] = useState(existing?.area ?? '')
  const [category, setCategory] = useState<EquipmentCategory>(
    (existing?.category as EquipmentCategory) ?? 'other',
  )
  const [extType, setExtType] = useState(
    existing?.ext_type || (existing?.category === 'wire' ? WIRE_TYPES[0] : EXT_TYPES[0]),
  )
  const [capacity, setCapacity] = useState(existing?.capacity ?? '')
  const [swl, setSwl] = useState(() => readSwl(existing?.category === 'wire' ? existing.capacity : ''))
  const [manufactureYear, setManufactureYear] = useState(existing?.manufacture_year ?? '')
  const [model, setModel] = useState(existing?.model ?? '')
  const [serialNo, setSerialNo] = useState(existing?.serial_no ?? '')
  const [frequency, setFrequency] = useState<Frequency>(
    (existing?.frequency as Frequency) ?? 'daily',
  )
  const [mode, setMode] = useState<InspectionMode>(
    (existing?.inspection_mode as InspectionMode) ?? 'simple',
  )
  const initialDue = existing?.next_due_date ?? todayRiyadh()
  const [weekday, setWeekday] = useState<number>(
    existing?.schedule_weekday ?? weekdayOf(initialDue),
  )
  const [monthdays, setMonthdays] = useState<number[]>(
    existing?.schedule_monthdays ?? [Number(initialDue.slice(8, 10))],
  )
  const [intervalDays, setIntervalDays] = useState<number>(existing?.interval_days ?? 14)
  const [checks, setChecks] = useState<CheckRow[]>([blankRow()])
  const [seeded, setSeeded] = useState(false)

  // seed the checklist editor once the existing items load
  useEffect(() => {
    if (existing && !seeded && checklistQuery.data) {
      const rows: CheckRow[] = checklistQuery.data.map((it) => ({
        id: it.id,
        text: it.item_text,
        kind: (it.kind as CheckKind) ?? 'check',
        unit: it.unit ?? '',
        min: it.min_value == null ? '' : String(it.min_value),
        max: it.max_value == null ? '' : String(it.max_value),
      }))
      setChecks(rows.length ? rows : [blankRow()])
      setSeeded(true)
    }
  }, [existing, seeded, checklistQuery.data])

  // older units may carry a free-text location — keep it selectable
  const locationOptions: string[] =
    existing && !FACTORIES.includes(existing.location as (typeof FACTORIES)[number])
      ? [existing.location, ...FACTORIES]
      : [...FACTORIES]

  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  /**
   * Selecting a category on a NEW unit pre-fills that category's standard
   * checklist (still editable). A checklist the user already customised is
   * left alone.
   */
  function checklistUntouched() {
    const current = checks.map((c) => c.text.trim()).filter(Boolean)
    return (
      current.length === 0 ||
      STOCK_CHECKLISTS.some((list) => list.map((x) => x.text).join('|') === current.join('|'))
    )
  }

  function loadDefaults(defaults: CheckTemplate[]) {
    if (!defaults.length || !checklistUntouched()) return
    setMode('checklist')
    setChecks(defaults.map(fromTemplate))
  }

  function onCategoryChange(next: EquipmentCategory) {
    setCategory(next)
    // an extinguisher's agent type makes no sense on a wire, and back
    const wireType = WIRE_TYPES.includes(extType as WireType) ? (extType as WireType) : 'Steel'
    if (next === 'wire') setExtType(wireType)
    if ((next === 'extinguisher' || next === 'hose') && !(EXT_TYPES as readonly string[]).includes(extType)) {
      setExtType(EXT_TYPES[0])
    }
    if (existing) return
    // each round has its own rhythm (BOS daily, the new rounds weekly)
    const freq = CATEGORY_FREQUENCY[next]
    if (freq) setFrequency(freq)
    loadDefaults(startingChecklist(next, location, wireType))
  }

  function onWireTypeChange(next: WireType) {
    setExtType(next)
    if (!existing) loadDefaults(startingChecklist('wire', location, next))
  }

  function onFactoryChange(next: string) {
    setLocation(next)
    // what a first-aid box holds is not the same in every factory
    if (!existing && category === 'first_aid') loadDefaults(startingChecklist(category, next, 'Steel'))
  }

  function setCheck(i: number, patch: Partial<CheckRow>) {
    setChecks((cur) => cur.map((c, idx) => (idx === i ? { ...c, ...patch } : c)))
  }
  function addCheck() {
    setChecks((cur) => [...cur, blankRow()])
  }
  function removeCheck(i: number) {
    setChecks((cur) => (cur.length <= 1 ? cur : cur.filter((_, idx) => idx !== i)))
  }

  async function syncChecklist(equipmentId: string) {
    const cleaned = checks.map((c) => ({ ...c, text: c.text.trim() })).filter((c) => c.text)
    const existingItems = checklistQuery.data ?? []

    if (mode !== 'checklist') {
      // switching to simple: retire any existing items
      const ids = existingItems.map((it) => it.id)
      if (ids.length) {
        await supabase.from('equipment_checklist_items').update({ is_active: false }).in('id', ids)
      }
      return
    }

    const keptIds = cleaned.filter((c) => c.id).map((c) => c.id as string)
    const toDeactivate = existingItems.filter((it) => !keptIds.includes(it.id)).map((it) => it.id)

    // upsert current rows in order
    for (let i = 0; i < cleaned.length; i++) {
      const row = cleaned[i]
      const reading = row.kind === 'number'
      const min = reading ? parseLimit(row.min) : null
      const max = reading ? parseLimit(row.max) : null
      const fields = {
        item_text: row.text,
        sort_order: i,
        kind: row.kind,
        unit: reading ? row.unit.trim() : '',
        min_value: typeof min === 'number' ? min : null,
        max_value: typeof max === 'number' ? max : null,
      }
      const { error: err } = row.id
        ? await supabase
            .from('equipment_checklist_items')
            .update({ ...fields, is_active: true })
            .eq('id', row.id)
        : await supabase
            .from('equipment_checklist_items')
            .insert({ ...fields, equipment_id: equipmentId })
      if (err) throw err
    }
    if (toDeactivate.length) {
      await supabase
        .from('equipment_checklist_items')
        .update({ is_active: false })
        .in('id', toDeactivate)
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    if (mode === 'checklist' && checks.every((c) => !c.text.trim())) {
      setError(t.equipment.checklistEmpty)
      return
    }
    if (mode === 'checklist') {
      for (const c of checks) {
        if (!c.text.trim() || c.kind !== 'number') continue
        const lo = parseLimit(c.min)
        const hi = parseLimit(c.max)
        if (lo === 'bad' || hi === 'bad' || (lo !== null && hi !== null && lo > hi)) {
          setError(`${t.equipment.badLimits}: ${c.text.trim()}`)
          return
        }
      }
    }

    const load = parseQuantity(swl.value)
    // a wire's load as it was saved stays, word for word, until somebody changes it
    const before = existing?.category === 'wire' ? existing.capacity : ''
    const same = !!before && swl.value === readSwl(before).value && swl.unit === readSwl(before).unit
    if (category === 'wire' && !same && (load === null || !swl.unit)) {
      setError(t.equipment.badSwl)
      return
    }
    const rated = category !== 'wire' ? capacity.trim() : same ? before : `${load} ${swl.unit}`

    const sortedMonthdays = [...monthdays].sort((a, b) => a - b)
    if (frequency === 'monthly' && sortedMonthdays.length === 0) {
      setError(t.equipment.pickAtLeastOneDay)
      return
    }

    setBusy(true)
    // extinguishers are named from their agent type + capacity
    const finalName =
      category === 'extinguisher'
        ? `طفاية ${extType} ${capacity.trim()}`.trim()
        : category === 'hose'
          ? `صندوق حريق ${extType} ${capacity.trim()}`.trim()
          : category === 'wire'
            ? `${extType === 'Fabric' ? 'سلينج قماش' : 'واير صلب'} ${rated}`
            : name.trim()
    const hasType = category === 'extinguisher' || category === 'hose' || category === 'wire'
    const base = {
      tag_number: tagNumber.trim(),
      name: finalName,
      location,
      area: area.trim(),
      category,
      ext_type: hasType ? extType : '',
      capacity: hasType ? rated : '',
      manufacture_year:
        category === 'extinguisher' || category === 'hose' ? manufactureYear.trim() : '',
      model: category === 'panel' ? model.trim() : '',
      serial_no:
        category === 'extinguisher' || category === 'hose' || category === 'panel'
          ? serialNo.trim()
          : '',
      schedule_weekday: frequency === 'weekly' || frequency === 'biweekly' ? weekday : null,
      schedule_monthdays: frequency === 'monthly' ? sortedMonthdays : null,
      interval_days: frequency === 'every_n_days' ? intervalDays : null,
    }

    // the first appearance follows the anchor the user chose; from then on
    // fn_next_due_after moves it along after each inspection
    const computedDue =
      frequency === 'weekly' || frequency === 'biweekly'
        ? nextWeekdayOnOrAfter(todayRiyadh(), weekday)
        : frequency === 'monthly'
          ? nextMonthdaysOnOrAfter(todayRiyadh(), sortedMonthdays)
          : (existing?.next_due_date ?? todayRiyadh())

    let equipmentId: string
    if (existing) {
      const { data, error: err } = await supabase
        .from('equipment')
        .update({ ...base, frequency, inspection_mode: mode, next_due_date: computedDue })
        .eq('id', existing.id)
        .select('id')
        .single()
      if (err || !data) {
        setBusy(false)
        setError(dbErrorMessage(err))
        return
      }
      equipmentId = data.id
    } else {
      const { data, error: err } = await supabase
        .from('equipment')
        .insert({
          ...base,
          equipment_type_id: typeQuery.data!,
          frequency,
          inspection_mode: mode,
          next_due_date: computedDue,
          qr_code: generateQrCode(),
        })
        .select('id')
        .single()
      if (err || !data) {
        setBusy(false)
        setError(dbErrorMessage(err))
        return
      }
      equipmentId = data.id
    }

    try {
      await syncChecklist(equipmentId)
    } catch (err) {
      setBusy(false)
      setError(dbErrorMessage(err))
      return
    }

    setBusy(false)
    await queryClient.invalidateQueries({ queryKey: ['equipment-list'] })
    await queryClient.invalidateQueries({ queryKey: ['equipment-detail'] })
    await queryClient.invalidateQueries({ queryKey: ['equipment-checklist'] })
    await queryClient.invalidateQueries({ queryKey: ['dashboard-counts'] })
    onSaved?.(equipmentId)
    onClose()
  }

  const loading = (!existing && typeQuery.isPending) || (!!existing && checklistQuery.isPending)
  const loadError = (!existing && typeQuery.error) || (!!existing && checklistQuery.error)

  return (
    <Modal title={existing ? t.equipment.editEquipment : t.equipment.addEquipment} onClose={onClose}>
      {loading ? (
        <Spinner />
      ) : loadError ? (
        <ErrorBox
          message={dbErrorMessage(typeQuery.error ?? checklistQuery.error)}
          onRetry={() => {
            void typeQuery.refetch()
            void checklistQuery.refetch()
          }}
        />
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label={category === 'wire' ? t.equipment.wireNo : t.equipment.code}>
            <input
              required
              dir="ltr"
              className={inputCls}
              value={tagNumber}
              onChange={(e) => setTagNumber(e.target.value)}
              placeholder={category === 'wire' ? 'W-001' : 'FE-001'}
            />
          </Field>

          <Field label={t.equipment.category}>
            <select
              className={selectCls}
              value={category}
              onChange={(e) => onCategoryChange(e.target.value as EquipmentCategory)}
            >
              {EQUIPMENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t.equipment.categories[c]}
                </option>
              ))}
            </select>
          </Field>

          {category === 'extinguisher' || category === 'hose' ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t.equipment.extType}>
                  <select
                    className={selectCls}
                    value={extType}
                    onChange={(e) => setExtType(e.target.value)}
                  >
                    {EXT_TYPES.map((x) => (
                      <option key={x} value={x}>
                        {x}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t.equipment.capacity}>
                  <input
                    required
                    className={inputCls}
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                    placeholder="6 ك"
                  />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t.equipment.manufactureYear}>
                  <input
                    dir="ltr"
                    className={inputCls}
                    value={manufactureYear}
                    onChange={(e) => setManufactureYear(e.target.value)}
                    placeholder="2022"
                  />
                </Field>
                <Field label={t.equipment.serialNo}>
                  <input
                    dir="ltr"
                    className={inputCls}
                    value={serialNo}
                    onChange={(e) => setSerialNo(e.target.value)}
                    placeholder="170269"
                  />
                </Field>
              </div>
            </>
          ) : category === 'wire' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t.equipment.wireType}>
                <select
                  className={selectCls}
                  value={extType}
                  onChange={(e) => onWireTypeChange(e.target.value as WireType)}
                >
                  {WIRE_TYPES.map((x) => (
                    <option key={x} value={x}>
                      {t.equipment.wireTypes[x]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.equipment.swl}>
                <div className="flex gap-2">
                  <input
                    required
                    inputMode="decimal"
                    className={`${inputCls} min-w-0`}
                    value={swl.value}
                    onChange={(e) => setSwl({ ...swl, value: e.target.value })}
                    placeholder="2"
                  />
                  <select
                    required={!existing || existing.category !== 'wire' || !!readSwl(existing.capacity).unit}
                    aria-label={t.equipment.swlUnit}
                    className={`${selectCls} w-24 shrink-0`}
                    value={swl.unit}
                    onChange={(e) => setSwl({ ...swl, unit: e.target.value })}
                  >
                    <option value="">{t.equipment.unit}</option>
                    {SWL_UNITS.map((u) => (
                      <option key={u}>{u}</option>
                    ))}
                  </select>
                </div>
              </Field>
            </div>
          ) : category === 'panel' ? (
            <>
              <Field label={t.equipment.name}>
                <input
                  required
                  className={inputCls}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Fire Alarm Control Panel"
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t.equipment.model}>
                  <input
                    className={inputCls}
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="Simplex 4010ES"
                  />
                </Field>
                <Field label={t.equipment.serialNo}>
                  <input
                    dir="ltr"
                    className={inputCls}
                    value={serialNo}
                    onChange={(e) => setSerialNo(e.target.value)}
                    placeholder="N.A"
                  />
                </Field>
              </div>
            </>
          ) : (
            <Field label={t.equipment.name}>
              <input
                required
                className={inputCls}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  category === 'department'
                    ? 'Welding department'
                    : category === 'pump_room'
                      ? 'Fire pump room'
                      : 'First aid box'
                }
              />
            </Field>
          )}
          <Field label={t.equipment.factory}>
            <select
              required
              className={selectCls}
              value={location}
              onChange={(e) => onFactoryChange(e.target.value)}
            >
              {locationOptions.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </Field>

          <Field label={t.equipment.area}>
            <input
              className={inputCls}
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="Assembly line 2"
            />
          </Field>

          <Field label={t.equipment.frequencyLabel}>
            <select
              className={selectCls}
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as Frequency)}
            >
              {FREQUENCIES.map((f) => (
                <option key={f} value={f}>
                  {t.frequency[f]}
                </option>
              ))}
            </select>
          </Field>

          {(frequency === 'weekly' || frequency === 'biweekly') && (
            <Field
              label={t.equipment.showOnWeekday}
              hint={frequency === 'biweekly' ? t.equipment.biweeklyHint : undefined}
            >
              <select
                className={selectCls}
                value={weekday}
                onChange={(e) => setWeekday(Number(e.target.value))}
              >
                {t.weekdays.map((d, i) => (
                  <option key={i} value={i}>
                    {d}
                  </option>
                ))}
              </select>
            </Field>
          )}

          {frequency === 'monthly' && (
            <Field label={t.equipment.dayOfMonth} hint={t.equipment.dayOfMonthHint}>
              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => {
                  const on = monthdays.includes(d)
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        setMonthdays((prev) =>
                          prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d],
                        )
                      }
                      className={`h-9 rounded-lg border-2 text-sm font-bold transition active:scale-95 ${
                        on
                          ? 'border-brand bg-brand text-on-brand'
                          : 'border-edge bg-surface text-body hover:bg-sunken'
                      }`}
                    >
                      {d}
                    </button>
                  )
                })}
              </div>
            </Field>
          )}

          {frequency === 'every_n_days' && (
            <Field label={t.equipment.everyNDays} hint={t.equipment.everyNDaysHint}>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={365}
                className={inputCls}
                value={intervalDays}
                onChange={(e) =>
                  setIntervalDays(Math.min(365, Math.max(1, Number(e.target.value) || 1)))
                }
              />
            </Field>
          )}

          {frequency === 'daily' && (
            <p className="rounded-xl bg-sunken px-3 py-2.5 text-xs font-semibold text-mute">
              {t.equipment.everyDayHint}
            </p>
          )}

          <div>
            <span className="mb-1 block text-sm font-semibold text-body">
              {t.equipment.inspectionMode}
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(['simple', 'checklist'] as InspectionMode[]).map((m) => (
                <button
                  type="button"
                  key={m}
                  onClick={() => setMode(m)}
                  className={`rounded-xl border-2 p-3 text-start transition ${
                    mode === m
                      ? 'border-brand bg-brand-tint'
                      : 'border-edge bg-surface hover:border-edge'
                  }`}
                >
                  <span className="block text-sm font-bold text-ink">
                    {m === 'simple' ? t.equipment.modeSimple : t.equipment.modeChecklist}
                  </span>
                  <span className="mt-0.5 block text-xs text-mute">
                    {m === 'simple' ? t.equipment.modeSimpleHint : t.equipment.modeChecklistHint}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {mode === 'checklist' && (
            <div className="space-y-2 rounded-xl border border-edge bg-sunken p-3">
              <span className="block text-sm font-bold text-body">
                {t.equipment.checklistItems}
              </span>
              {category === 'department' && (
                <p className="text-xs font-semibold text-mute">{t.bos.checklistHint}</p>
              )}
              {checks.map((c, i) => (
                <div key={i} className="space-y-1.5 rounded-lg border border-hair bg-surface p-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-raised text-xs font-bold text-body">
                      {i + 1}
                    </span>
                    <input
                      className={inputCls}
                      placeholder={t.equipment.checkItemPlaceholder}
                      aria-label={`${t.equipment.checkItemPlaceholder} ${i + 1}`}
                      value={c.text}
                      onChange={(e) => setCheck(i, { text: e.target.value })}
                    />
                    <button
                      type="button"
                      aria-label={t.common.delete}
                      onClick={() => removeCheck(i)}
                      className="shrink-0 rounded p-1.5 text-danger hover:bg-danger-tint"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 ps-8">
                    <select
                      className={`${inputCls} w-auto py-1.5 text-xs`}
                      aria-label={t.equipment.itemKind}
                      value={c.kind}
                      onChange={(e) => setCheck(i, { kind: e.target.value as CheckKind })}
                    >
                      {CHECK_KINDS.map((k) => (
                        <option key={k} value={k}>
                          {t.equipment.kinds[k]}
                        </option>
                      ))}
                    </select>
                    {c.kind === 'number' && (
                      <>
                        <input
                          className={`${inputCls} w-20 py-1.5 text-xs`}
                          aria-label={t.equipment.unit}
                          placeholder={t.equipment.unit}
                          maxLength={20}
                          value={c.unit}
                          onChange={(e) => setCheck(i, { unit: e.target.value })}
                        />
                        <input
                          dir="ltr"
                          inputMode="decimal"
                          className={`${inputCls} w-20 py-1.5 text-xs`}
                          aria-label={t.equipment.minValue}
                          placeholder={t.equipment.minValue}
                          value={c.min}
                          onChange={(e) => setCheck(i, { min: e.target.value })}
                        />
                        <input
                          dir="ltr"
                          inputMode="decimal"
                          className={`${inputCls} w-20 py-1.5 text-xs`}
                          aria-label={t.equipment.maxValue}
                          placeholder={t.equipment.maxValue}
                          value={c.max}
                          onChange={(e) => setCheck(i, { max: e.target.value })}
                        />
                      </>
                    )}
                  </div>
                </div>
              ))}
              <p className="text-xs text-mute">{t.equipment.kindsHint}</p>
              <button type="button" onClick={addCheck} className={`${btnSecondary} w-full`}>
                + {t.equipment.addCheckItem}
              </button>
            </div>
          )}

          {error && <ErrorBox message={error} />}

          <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
            {busy ? t.common.saving : t.common.save}
          </button>
        </form>
      )}
    </Modal>
  )
}
