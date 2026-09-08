import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { PpeItem, PpeVariant } from '../../lib/domain'
import {
  Card,
  Spinner,
  ErrorBox,
  PageHeader,
  Badge,
  Modal,
  Field,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'

async function fetchItems() {
  const [itemsRes, variantsRes] = await Promise.all([
    supabase.from('ppe_items').select('*').order('name'),
    supabase.from('ppe_variants').select('*').order('size_label'),
  ])
  if (itemsRes.error) throw itemsRes.error
  if (variantsRes.error) throw variantsRes.error
  return {
    items: (itemsRes.data ?? []) as PpeItem[],
    variants: (variantsRes.data ?? []) as PpeVariant[],
  }
}

function ItemFormModal({ existing, onClose }: { existing?: PpeItem; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(existing?.name ?? '')
  const [category, setCategory] = useState(existing?.category ?? '')
  const [unit, setUnit] = useState(existing?.unit ?? 'قطعة')
  const [isReturnable, setIsReturnable] = useState(existing?.is_returnable ?? false)
  const [isActive, setIsActive] = useState(existing?.is_active ?? true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const payload = {
      name: name.trim(),
      category: category.trim() || null,
      unit: unit.trim() || 'قطعة',
      is_returnable: isReturnable,
      is_active: isActive,
    }
    const result = existing
      ? await supabase.from('ppe_items').update(payload).eq('id', existing.id)
      : await supabase.from('ppe_items').insert(payload)
    setBusy(false)
    if (result.error) {
      setError(dbErrorMessage(result.error))
      return
    }
    await queryClient.invalidateQueries({ queryKey: ['ppe-items-admin'] })
    await queryClient.invalidateQueries({ queryKey: ['ppe-stock'] })
    onClose()
  }

  return (
    <Modal title={existing ? t.ppeItems.editItem : t.ppeItems.addItem} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label={t.common.name}>
          <input required className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={t.ppeItems.category}>
          <input className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)} />
        </Field>
        <Field label={t.ppeItems.unit}>
          <input required className={inputCls} value={unit} onChange={(e) => setUnit(e.target.value)} />
        </Field>
        <label className="flex items-center gap-2 font-semibold text-slate-700">
          <input
            type="checkbox"
            className="h-5 w-5 accent-teal-700"
            checked={isReturnable}
            onChange={(e) => setIsReturnable(e.target.checked)}
            disabled={!!existing}
          />
          {t.ppeItems.returnable}
        </label>
        {existing && (
          <label className="flex items-center gap-2 font-semibold text-slate-700">
            <input
              type="checkbox"
              className="h-5 w-5 accent-teal-700"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            {t.common.active}
          </label>
        )}
        {error && <ErrorBox message={error} />}
        <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
          {busy ? t.common.saving : t.common.save}
        </button>
      </form>
    </Modal>
  )
}

function VariantFormModal({
  item,
  existing,
  onClose,
}: {
  item: PpeItem
  existing?: PpeVariant
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [typeName, setTypeName] = useState(existing?.type_name ?? '')
  const [sizeLabel, setSizeLabel] = useState(existing?.size_label ?? '')
  const [sku, setSku] = useState(existing?.sku ?? '')
  const [minStock, setMinStock] = useState(String(existing?.min_stock ?? 0))
  const [price, setPrice] = useState(String(existing?.unit_price ?? 0))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const payload = {
      ppe_item_id: item.id,
      type_name: typeName.trim(),
      size_label: sizeLabel.trim(),
      sku: sku.trim(),
      min_stock: Math.max(0, Number(minStock) || 0),
      unit_price: Math.max(0, Number(price) || 0),
    }
    const result = existing
      ? await supabase.from('ppe_variants').update(payload).eq('id', existing.id)
      : await supabase.from('ppe_variants').insert(payload)
    setBusy(false)
    if (result.error) {
      setError(dbErrorMessage(result.error))
      return
    }
    await queryClient.invalidateQueries({ queryKey: ['ppe-items-admin'] })
    await queryClient.invalidateQueries({ queryKey: ['ppe-stock'] })
    onClose()
  }

  return (
    <Modal
      title={`${existing ? t.common.edit : t.ppeItems.addVariant} — ${item.name}`}
      onClose={onClose}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label={t.requests.type} hint={t.ppeItems.typeHint}>
          <input
            className={inputCls}
            value={typeName}
            onChange={(e) => setTypeName(e.target.value)}
          />
        </Field>
        <Field label={t.ppeItems.sizeLabel}>
          <input
            required
            className={inputCls}
            value={sizeLabel}
            onChange={(e) => setSizeLabel(e.target.value)}
          />
        </Field>
        <Field label={t.requests.price}>
          <input
            required
            type="number"
            min="0"
            step="0.01"
            dir="ltr"
            className={inputCls}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </Field>
        <Field label={t.stock.sku} hint={t.ppeItems.skuHint}>
          <input
            required
            dir="ltr"
            className={inputCls}
            value={sku}
            onChange={(e) => setSku(e.target.value)}
          />
        </Field>
        <Field label={t.ppeItems.minStock}>
          <input
            required
            type="number"
            min="0"
            step="1"
            className={inputCls}
            value={minStock}
            onChange={(e) => setMinStock(e.target.value)}
          />
        </Field>
        {error && <ErrorBox message={error} />}
        <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
          {busy ? t.common.saving : t.common.save}
        </button>
      </form>
    </Modal>
  )
}

/**
 * One price for a whole type. Sizes of the same make almost always cost the
 * same, so this is the field you actually reach for; a size that differs can
 * still be edited on its own row.
 */
function TypePrice({
  item,
  type,
  variants,
}: {
  item: PpeItem
  type: string
  variants: PpeVariant[]
}) {
  const queryClient = useQueryClient()
  const prices = [...new Set(variants.map((v) => Number(v.unit_price)))]
  const shared = prices.length === 1 ? prices[0] : null
  const [value, setValue] = useState(shared === null ? '' : String(shared))
  const [busy, setBusy] = useState(false)

  async function save() {
    const next = Math.max(0, Number(value) || 0)
    if (shared !== null && next === shared) return
    if (value.trim() === '') return
    setBusy(true)
    const { error } = await supabase
      .from('ppe_variants')
      .update({ unit_price: next })
      .eq('ppe_item_id', item.id)
      .eq('type_name', type)
    setBusy(false)
    if (error) {
      window.alert(dbErrorMessage(error))
      return
    }
    await queryClient.invalidateQueries({ queryKey: ['ppe-items-admin'] })
    await queryClient.invalidateQueries({ queryKey: ['ppe-stock'] })
  }

  return (
    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
      {t.requests.price}
      <input
        type="number"
        min="0"
        step="0.01"
        dir="ltr"
        disabled={busy}
        placeholder={shared === null ? t.ppeItems.mixedPrice : ''}
        className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center font-semibold text-slate-700 focus:border-teal-600 focus:outline-none"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => void save()}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
    </label>
  )
}

export function PpeItemsPage() {
  const [showAddItem, setShowAddItem] = useState(false)
  const [editItem, setEditItem] = useState<PpeItem | null>(null)
  const [variantTarget, setVariantTarget] = useState<{ item: PpeItem; variant?: PpeVariant } | null>(
    null,
  )

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['ppe-items-admin'],
    queryFn: fetchItems,
  })

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  return (
    <div className="space-y-4">
      <PageHeader
        title={t.ppeItems.title}
        action={
          <button type="button" className={btnPrimary} onClick={() => setShowAddItem(true)}>
            {t.ppeItems.addItem}
          </button>
        }
      />

      {data.items.map((item) => {
        const variants = data.variants.filter((v) => v.ppe_item_id === item.id)
        return (
          <Card key={item.id}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="font-bold text-slate-800">{item.name}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge tone={item.is_returnable ? 'teal' : 'slate'}>
                    {item.is_returnable ? t.ppeItems.returnable : t.ppeItems.consumable}
                  </Badge>
                  {item.category && <Badge tone="slate">{item.category}</Badge>}
                  {!item.is_active && <Badge tone="red">{t.common.inactive}</Badge>}
                </div>
              </div>
              <button
                type="button"
                className="rounded-lg px-2 py-1 text-sm font-bold text-teal-700 hover:bg-teal-50"
                onClick={() => setEditItem(item)}
              >
                {t.common.edit}
              </button>
            </div>

            <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
              {[...new Set(variants.map((v) => v.type_name))].map((type) => (
                <div key={type} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-500">
                      {type || t.ppeItems.noType}
                    </p>
                    <TypePrice
                      item={item}
                      type={type}
                      variants={variants.filter((v) => v.type_name === type)}
                    />
                  </div>
                  {variants
                    .filter((v) => v.type_name === type)
                    .map((v) => (
                      <div
                        key={v.id}
                        className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm"
                      >
                        <span className="font-semibold text-slate-700">
                          {v.size_label}
                          <span className="ms-2 font-mono text-xs text-slate-400" dir="ltr">
                            {v.sku}
                          </span>
                        </span>
                        <span className="flex items-center gap-3">
                          <span className="text-xs text-slate-500" dir="ltr">
                            {Number(v.unit_price) > 0 ? Number(v.unit_price).toFixed(2) : '—'}
                          </span>
                          <span className="text-xs text-slate-500">
                            {t.ppeItems.minStock}: {v.min_stock}
                          </span>
                          <button
                            type="button"
                            className="text-xs font-bold text-teal-700"
                            onClick={() => setVariantTarget({ item, variant: v })}
                          >
                            {t.common.edit}
                          </button>
                        </span>
                      </div>
                    ))}
                </div>
              ))}
              <button
                type="button"
                className={`${btnSecondary} w-full py-2 text-sm`}
                onClick={() => setVariantTarget({ item })}
              >
                {t.ppeItems.addVariant}
              </button>
            </div>
          </Card>
        )
      })}

      {showAddItem && <ItemFormModal onClose={() => setShowAddItem(false)} />}
      {editItem && <ItemFormModal existing={editItem} onClose={() => setEditItem(null)} />}
      {variantTarget && (
        <VariantFormModal
          item={variantTarget.item}
          existing={variantTarget.variant}
          onClose={() => setVariantTarget(null)}
        />
      )}
    </div>
  )
}
