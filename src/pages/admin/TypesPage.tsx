import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { ChecklistItem, EquipmentType, Frequency } from '../../lib/domain'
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

const frequencies: Frequency[] = ['daily', 'weekly', 'monthly']

async function fetchTypesAndItems() {
  const [tyRes, itRes] = await Promise.all([
    supabase.from('equipment_types').select('*').order('name'),
    supabase.from('checklist_items').select('*').order('sort_order'),
  ])
  if (tyRes.error) throw tyRes.error
  if (itRes.error) throw itRes.error
  return {
    types: (tyRes.data ?? []) as EquipmentType[],
    items: (itRes.data ?? []) as ChecklistItem[],
  }
}

function TypeFormModal({
  existing,
  onClose,
}: {
  existing?: EquipmentType
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(existing?.name ?? '')
  const [frequency, setFrequency] = useState<string>(existing?.default_frequency ?? 'monthly')
  const [isActive, setIsActive] = useState(existing?.is_active ?? true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const payload = { name: name.trim(), default_frequency: frequency, is_active: isActive }
    const result = existing
      ? await supabase.from('equipment_types').update(payload).eq('id', existing.id)
      : await supabase.from('equipment_types').insert(payload)
    setBusy(false)
    if (result.error) {
      setError(dbErrorMessage(result.error))
      return
    }
    await queryClient.invalidateQueries({ queryKey: ['types-admin'] })
    onClose()
  }

  return (
    <Modal title={existing ? t.common.edit : t.types.addType} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label={t.types.typeName}>
          <input required className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={t.types.defaultFrequency}>
          <select className={inputCls} value={frequency} onChange={(e) => setFrequency(e.target.value)}>
            {frequencies.map((f) => (
              <option key={f} value={f}>
                {t.frequency[f]}
              </option>
            ))}
          </select>
        </Field>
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

function ChecklistEditor({ typeId, items }: { typeId: string; items: ChecklistItem[] }) {
  const queryClient = useQueryClient()
  const [newText, setNewText] = useState('')
  const [editing, setEditing] = useState<ChecklistItem | null>(null)
  const [editText, setEditText] = useState('')
  const [error, setError] = useState<string | null>(null)

  const active = items.filter((it) => it.is_active)

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['types-admin'] })
  }

  async function addItem(e: FormEvent) {
    e.preventDefault()
    const text = newText.trim()
    if (!text) return
    const maxOrder = Math.max(0, ...items.map((it) => it.sort_order))
    const { error: err } = await supabase
      .from('checklist_items')
      .insert({ equipment_type_id: typeId, item_text: text, sort_order: maxOrder + 1 })
    if (err) {
      setError(dbErrorMessage(err))
      return
    }
    setNewText('')
    setError(null)
    await refresh()
  }

  async function move(item: ChecklistItem, dir: -1 | 1) {
    const idx = active.findIndex((it) => it.id === item.id)
    const other = active[idx + dir]
    if (!other) return
    // swap sort orders in two updates; harmless if one fails (order self-heals on next move)
    const [r1, r2] = await Promise.all([
      supabase.from('checklist_items').update({ sort_order: other.sort_order }).eq('id', item.id),
      supabase.from('checklist_items').update({ sort_order: item.sort_order }).eq('id', other.id),
    ])
    if (r1.error || r2.error) setError(dbErrorMessage(r1.error ?? r2.error))
    await refresh()
  }

  async function saveEdit(e: FormEvent) {
    e.preventDefault()
    if (!editing) return
    const { error: err } = await supabase
      .from('checklist_items')
      .update({ item_text: editText.trim() })
      .eq('id', editing.id)
    if (err) {
      setError(dbErrorMessage(err))
      return
    }
    setEditing(null)
    await refresh()
  }

  async function deactivate(item: ChecklistItem) {
    const { error: err } = await supabase
      .from('checklist_items')
      .update({ is_active: false })
      .eq('id', item.id)
    if (err) setError(dbErrorMessage(err))
    await refresh()
  }

  return (
    <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
      <p className="text-sm font-bold text-slate-600">{t.types.checklist}</p>

      {active.length === 0 && <p className="text-sm text-slate-400">{t.types.noItems}</p>}

      {active.map((item, idx) => (
        <div key={item.id} className="flex items-center gap-2 rounded-lg bg-slate-50 p-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-600">
            {idx + 1}
          </span>
          <p className="flex-1 text-sm text-slate-700">{item.item_text}</p>
          <div className="flex shrink-0 gap-1">
            <button
              type="button"
              aria-label={t.types.moveUp}
              disabled={idx === 0}
              onClick={() => void move(item, -1)}
              className="rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30"
            >
              ▲
            </button>
            <button
              type="button"
              aria-label={t.types.moveDown}
              disabled={idx === active.length - 1}
              onClick={() => void move(item, 1)}
              className="rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30"
            >
              ▼
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(item)
                setEditText(item.item_text)
              }}
              className="rounded p-1 text-teal-700 hover:bg-teal-50"
            >
              {t.common.edit}
            </button>
            <button
              type="button"
              onClick={() => void deactivate(item)}
              className="rounded p-1 text-red-600 hover:bg-red-50"
            >
              {t.common.delete}
            </button>
          </div>
        </div>
      ))}

      <form onSubmit={addItem} className="flex gap-2">
        <input
          className={inputCls}
          placeholder={t.types.itemText}
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
        />
        <button type="submit" className={btnSecondary}>
          {t.types.addItem}
        </button>
      </form>

      {error && <ErrorBox message={error} />}

      {editing && (
        <Modal title={t.common.edit} onClose={() => setEditing(null)}>
          <form onSubmit={saveEdit} className="space-y-4">
            <Field label={t.types.itemText}>
              <input
                required
                className={inputCls}
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
              />
            </Field>
            <button type="submit" className={`${btnPrimary} w-full`}>
              {t.common.save}
            </button>
          </form>
        </Modal>
      )}
    </div>
  )
}

export function TypesPage() {
  const [showAdd, setShowAdd] = useState(false)
  const [editType, setEditType] = useState<EquipmentType | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['types-admin'],
    queryFn: fetchTypesAndItems,
  })

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  return (
    <div className="space-y-4">
      <PageHeader
        title={t.types.title}
        action={
          <button type="button" className={btnPrimary} onClick={() => setShowAdd(true)}>
            {t.types.addType}
          </button>
        }
      />

      {data.types.map((ty) => {
        const items = data.items.filter((it) => it.equipment_type_id === ty.id)
        return (
          <Card key={ty.id}>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                className="flex-1 text-start"
                onClick={() => setExpanded(expanded === ty.id ? null : ty.id)}
              >
                <p className="font-bold text-slate-800">{ty.name}</p>
                <p className="text-xs text-slate-500">
                  {t.types.defaultFrequency}: {t.frequency[ty.default_frequency]}
                </p>
              </button>
              <div className="flex items-center gap-2">
                {!ty.is_active && <Badge tone="slate">{t.common.inactive}</Badge>}
                <button
                  type="button"
                  className="rounded-lg px-2 py-1 text-sm font-bold text-teal-700 hover:bg-teal-50"
                  onClick={() => setEditType(ty)}
                >
                  {t.common.edit}
                </button>
              </div>
            </div>
            {expanded === ty.id && <ChecklistEditor typeId={ty.id} items={items} />}
          </Card>
        )
      })}

      {showAdd && <TypeFormModal onClose={() => setShowAdd(false)} />}
      {editType && <TypeFormModal existing={editType} onClose={() => setEditType(null)} />}
    </div>
  )
}
