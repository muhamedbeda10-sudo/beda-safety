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
  Modal,
  Field,
  EmptyState,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'

async function fetchStock() {
  const [levelsRes, movesRes] = await Promise.all([
    supabase
      .from('v_stock_levels')
      .select('*')
      .eq('item_active', true)
      .order('item_name')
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
                {l.item_name} — {l.size_label} ({t.stock.current}: {l.current_qty})
              </option>
            ))}
          </select>
        </Field>
        <Field
          label={t.common.quantity}
          hint={mode === 'adjust' ? t.stock.adjustHint : undefined}
        >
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

const ALL = '__all__'

export function StockPage() {
  const { role } = useAuth()
  const canWrite = role === 'storekeeper' || role === 'admin'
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
          (l.sku ?? '').toLowerCase().includes(q)),
    )
  }, [data, search, category, lowOnly])

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  const totalPieces = data.levels.reduce((sum, l) => sum + (l.current_qty ?? 0), 0)
  const lowCount = data.levels.filter((l) => l.below_min).length

  const variantName = (id: string) => {
    const l = data.levels.find((x) => x.variant_id === id)
    return l ? `${l.item_name} — ${l.size_label}` : id.slice(0, 8)
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t.stock.title}
        subtitle={`${data.levels.length} ${t.stock.linesSuffix} · ${totalPieces} ${t.stock.piecesSuffix}`}
      />

      {canWrite && (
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
            lowOnly ? 'bg-amber-500 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'
          }`}
        >
          {t.stock.belowMin} ({lowCount})
        </button>
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-start text-slate-600">
              <th className="px-3 py-2.5 text-start font-bold">{t.stock.item}</th>
              <th className="px-3 py-2.5 text-start font-bold">{t.stock.size}</th>
              <th className="px-3 py-2.5 text-center font-bold">{t.stock.current}</th>
              <th className="px-3 py-2.5 text-center font-bold">{t.stock.minStock}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((l) => (
              <tr
                key={l.variant_id}
                className={`border-b border-slate-100 last:border-0 ${
                  l.below_min ? 'bg-amber-50' : ''
                }`}
              >
                <td className="px-3 py-2.5 font-semibold text-slate-800">
                  {l.item_name}
                  {l.below_min && (
                    <span className="ms-2">
                      <Badge tone="amber">{t.stock.belowMin}</Badge>
                    </span>
                  )}
                </td>
                <td className="px-3 py-2.5 text-slate-600">{l.size_label}</td>
                <td
                  className={`px-3 py-2.5 text-center font-extrabold ${
                    l.below_min ? 'text-amber-700' : 'text-slate-800'
                  }`}
                >
                  {l.current_qty}
                </td>
                <td className="px-3 py-2.5 text-center text-slate-500">{l.min_stock}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <EmptyState message={t.common.noData} />}
      </Card>

      <h2 className="text-base font-bold text-slate-700">{t.stock.movements}</h2>
      <Card className="divide-y divide-slate-100 p-0">
        {data.movements.length === 0 && (
          <p className="p-4 text-sm text-slate-400">{t.common.noData}</p>
        )}
        {data.movements.map((m) => (
          <div key={m.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
            <div>
              <p className="font-semibold text-slate-700">{variantName(m.ppe_variant_id)}</p>
              <p className="text-xs text-slate-500">{formatDateTime(m.moved_at)}</p>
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
                className={`font-mono font-extrabold ${m.qty > 0 ? 'text-emerald-700' : 'text-red-700'}`}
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
