import { useMemo, useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { StockLevel, StockMovement } from '../../lib/domain'
import { useAuth } from '../../auth/AuthProvider'
import { formatDateTime } from '../../lib/format'
import {
  Card,
  Spinner,
  ErrorBox,
  PageHeader,
  Badge,
  EmptyState,
  Modal,
  Field,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'

const ALL = '__all__'

async function fetchStock() {
  const [levelsRes, movesRes] = await Promise.all([
    supabase
      .from('v_stock_levels')
      .select('*')
      .eq('item_active', true)
      .order('item_name')
      .order('type_name')
      .order('size_label'),
    supabase
      .from('stock_movements')
      .select('*')
      .order('moved_at', { ascending: false })
      .limit(15),
  ])
  if (levelsRes.error) throw levelsRes.error
  if (movesRes.error) throw movesRes.error
  return {
    levels: (levelsRes.data ?? []) as StockLevel[],
    movements: (movesRes.data ?? []) as StockMovement[],
  }
}

/** "item — type — size", leaving out the placeholder levels. */
function label(l: Pick<StockLevel, 'item_name' | 'type_name' | 'size_label'>) {
  return [l.item_name, l.type_name || null, l.size_label === 'One size' ? null : l.size_label]
    .filter(Boolean)
    .join(' — ')
}

function MovementModal({
  mode,
  levels,
  onClose,
}: {
  mode: 'in' | 'adjust'
  levels: StockLevel[]
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const { profile } = useAuth()
  const [variantId, setVariantId] = useState(levels[0]?.variant_id ?? '')
  const [qty, setQty] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    const parsed = Number(qty)
    if (!Number.isInteger(parsed)) {
      setError(t.stock.qtyNotZero)
      return
    }
    if (mode === 'in' && parsed <= 0) {
      setError(t.stock.qtyPositive)
      return
    }
    if (mode === 'adjust' && parsed === 0) {
      setError(t.stock.qtyNotZero)
      return
    }
    if (!profile) return

    setBusy(true)
    const { error: err } = await supabase.from('stock_movements').insert({
      ppe_variant_id: variantId,
      movement_type: mode,
      qty: parsed,
      done_by: profile.id,
      note: note.trim() || null,
    })
    setBusy(false)
    if (err) {
      setError(dbErrorMessage(err))
      return
    }
    await queryClient.invalidateQueries({ queryKey: ['ppe-stock'] })
    await queryClient.invalidateQueries({ queryKey: ['dashboard-counts'] })
    onClose()
  }

  return (
    <Modal title={mode === 'in' ? t.stock.stockInTitle : t.stock.adjustTitle} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label={t.stock.variant}>
          <select
            required
            className={inputCls}
            value={variantId}
            onChange={(e) => setVariantId(e.target.value)}
          >
            {levels.map((l) => (
              <option key={l.variant_id} value={l.variant_id!}>
                {label(l)} ({t.stock.current}: {l.current_qty})
              </option>
            ))}
          </select>
        </Field>
        <Field label={t.common.quantity} hint={mode === 'adjust' ? t.stock.adjustHint : undefined}>
          <input
            required
            type="number"
            step="1"
            className={inputCls}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
        </Field>
        <Field label={t.common.note}>
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {error && <ErrorBox message={error} />}
        <button type="submit" disabled={busy || !variantId} className={`${btnPrimary} w-full`}>
          {busy ? t.common.saving : t.common.save}
        </button>
      </form>
    </Modal>
  )
}

/** The minimum is set here, because this is the screen where you notice it. */
function MinCell({ level }: { level: StockLevel }) {
  const queryClient = useQueryClient()
  const [value, setValue] = useState(String(level.min_stock ?? 0))
  const [busy, setBusy] = useState(false)

  async function save() {
    const next = Math.max(0, Number(value) || 0)
    if (next === (level.min_stock ?? 0)) {
      setValue(String(level.min_stock ?? 0))
      return
    }
    setBusy(true)
    const { error } = await supabase
      .from('ppe_variants')
      .update({ min_stock: next })
      .eq('id', level.variant_id!)
    setBusy(false)
    if (error) {
      window.alert(dbErrorMessage(error))
      setValue(String(level.min_stock ?? 0))
      return
    }
    await queryClient.invalidateQueries({ queryKey: ['ppe-stock'] })
    await queryClient.invalidateQueries({ queryKey: ['dashboard-counts'] })
  }

  return (
    <input
      type="number"
      min="0"
      step="1"
      dir="ltr"
      disabled={busy}
      className="w-16 rounded-lg border border-edge bg-surface px-2 py-1 text-center text-sm font-semibold text-body focus:border-teal-600 focus:outline-none"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => void save()}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  )
}

export function StockPage() {
  const { can } = useAuth()
  const canStock = can('store.stock')
  const canCatalogue = can('store.catalogue')
  const [modal, setModal] = useState<'in' | 'adjust' | null>(null)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState(ALL)
  const [lowOnly, setLowOnly] = useState(false)

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['ppe-stock'],
    queryFn: fetchStock,
  })

  const categories = useMemo(
    () => [...new Set((data?.levels ?? []).map((l) => l.category || '—'))].sort(),
    [data],
  )

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (data?.levels ?? []).filter(
      (l) =>
        (category === ALL || (l.category || '—') === category) &&
        (!lowOnly || l.below_min) &&
        (!q ||
          (l.item_name ?? '').toLowerCase().includes(q) ||
          (l.type_name ?? '').toLowerCase().includes(q) ||
          (l.sku ?? '').toLowerCase().includes(q)),
    )
  }, [data, search, category, lowOnly])

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  const onHand = data.levels.reduce((s, l) => s + (l.current_qty ?? 0), 0)
  const reserved = data.levels.reduce((s, l) => s + (l.reserved_qty ?? 0), 0)
  const value = data.levels.reduce(
    (s, l) => s + (l.current_qty ?? 0) * Number(l.unit_price ?? 0),
    0,
  )
  const low = data.levels.filter((l) => l.below_min)

  const variantName = (id: string) => {
    const l = data.levels.find((x) => x.variant_id === id)
    return l ? label(l) : id.slice(0, 8)
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t.stock.title}
        subtitle={`${data.levels.length} ${t.stock.linesSuffix} · ${onHand} ${t.stock.piecesSuffix}${
          value > 0 ? ` · ${value.toFixed(2)}` : ''
        }`}
      />

      {low.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-warn/10 p-4">
          <p className="font-bold text-warn">
            ⚠ {t.stock.lowAlarm.replace('{n}', String(low.length))}
          </p>
          <p className="mt-1 text-sm text-warn">
            {low
              .slice(0, 4)
              .map((l) => `${label(l)} (${l.available_qty}/${l.min_stock})`)
              .join(' · ')}
            {low.length > 4 && ` … +${low.length - 4}`}
          </p>
        </div>
      )}

      {canStock && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={btnPrimary} onClick={() => setModal('in')}>
            {t.stock.stockIn}
          </button>
          <button type="button" className={btnSecondary} onClick={() => setModal('adjust')}>
            {t.stock.adjust}
          </button>
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <input
          className={inputCls}
          placeholder={t.stock.searchPlaceholder}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value={ALL}>{t.common.all}</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setLowOnly((v) => !v)}
          className={`rounded-xl px-4 py-2.5 text-sm font-bold transition ${
            lowOnly ? 'bg-amber-500 text-white' : 'bg-surface text-body ring-1 ring-edge'
          }`}
        >
          {t.stock.belowMin} ({low.length})
        </button>
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-edge bg-sunken text-start text-body">
              <th className="px-3 py-2.5 text-start font-bold">{t.stock.item}</th>
              <th className="px-3 py-2.5 text-start font-bold">{t.requests.type}</th>
              <th className="px-3 py-2.5 text-start font-bold">{t.stock.size}</th>
              <th className="px-3 py-2.5 text-center font-bold">{t.stock.onHand}</th>
              <th className="px-3 py-2.5 text-center font-bold">{t.stock.reserved}</th>
              <th className="px-3 py-2.5 text-center font-bold">{t.stock.available}</th>
              <th className="px-3 py-2.5 text-center font-bold">{t.stock.minStock}</th>
              <th className="px-3 py-2.5 text-center font-bold">{t.requests.price}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((l) => (
              <tr
                key={l.variant_id}
                className={`border-b border-hair last:border-0 ${l.below_min ? 'bg-warn/10' : ''}`}
              >
                <td className="px-3 py-2 font-semibold text-ink">
                  {l.item_name}
                  {l.below_min && (
                    <span className="ms-2">
                      <Badge tone="amber">{t.stock.belowMin}</Badge>
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 text-body">{l.type_name || '—'}</td>
                <td className="px-3 py-2 text-mute">
                  {l.size_label === 'One size' ? '—' : l.size_label}
                </td>
                <td className="px-3 py-2 text-center font-extrabold text-ink">
                  {l.current_qty}
                </td>
                <td className="px-3 py-2 text-center text-mute">
                  {l.reserved_qty ? l.reserved_qty : '—'}
                </td>
                <td
                  className={`px-3 py-2 text-center font-extrabold ${
                    l.below_min ? 'text-warn' : 'text-accent'
                  }`}
                >
                  {l.available_qty}
                </td>
                <td className="px-3 py-2 text-center">
                  {canCatalogue ? <MinCell level={l} /> : (l.min_stock ?? 0)}
                </td>
                <td className="px-3 py-2 text-center text-body" dir="ltr">
                  {Number(l.unit_price ?? 0) > 0 ? Number(l.unit_price).toFixed(2) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <EmptyState message={t.common.noData} />}
      </Card>

      {reserved > 0 && (
        <p className="text-xs text-mute">
          {t.stock.reservedNote.replace('{n}', String(reserved))}
        </p>
      )}

      <h2 className="text-base font-bold text-body">{t.stock.movements}</h2>
      <Card className="divide-y divide-hair p-0">
        {data.movements.length === 0 && (
          <p className="p-4 text-sm text-faint">{t.common.noData}</p>
        )}
        {data.movements.map((m) => (
          <div key={m.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
            <div>
              <p className="font-semibold text-body">{variantName(m.ppe_variant_id)}</p>
              <p className="text-xs text-mute">{formatDateTime(m.moved_at)}</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge
                tone={
                  m.movement_type === 'in' || m.movement_type === 'return'
                    ? 'green'
                    : m.movement_type === 'issue'
                      ? 'red'
                      : 'slate'
                }
              >
                {t.stock.movementType[m.movement_type]}
              </Badge>
              <span
                dir="ltr"
                className={`font-mono font-extrabold ${m.qty > 0 ? 'text-good' : 'text-danger'}`}
              >
                {m.qty > 0 ? `+${m.qty}` : m.qty}
              </span>
            </div>
          </div>
        ))}
      </Card>

      {modal && <MovementModal mode={modal} levels={data.levels} onClose={() => setModal(null)} />}
    </div>
  )
}
