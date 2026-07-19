import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { Equipment } from '../lib/domain'
import { FACTORIES, generateQrCode } from '../lib/domain'
import { todayRiyadh } from '../lib/format'
import { Modal, Field, inputCls, btnPrimary, ErrorBox, Spinner } from './ui'
import { t, dbErrorMessage } from '../i18n/ar'

interface Props {
  existing?: Equipment
  onClose: () => void
  onSaved?: (id: string) => void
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

/**
 * Register / edit an equipment unit: code + name + factory.
 * The QR value is generated automatically on creation; after saving,
 * the caller redirects to the printable label.
 */
export function EquipmentFormModal({ existing, onClose, onSaved }: Props) {
  const queryClient = useQueryClient()

  const typeQuery = useQuery({
    queryKey: ['default-equipment-type'],
    queryFn: fetchDefaultTypeId,
    enabled: !existing,
  })

  const [tagNumber, setTagNumber] = useState(existing?.tag_number ?? '')
  const [name, setName] = useState(existing?.name ?? '')
  const [location, setLocation] = useState(existing?.location ?? FACTORIES[0])

  // older units may carry a free-text location — keep it selectable
  const locationOptions: string[] =
    existing && !FACTORIES.includes(existing.location as (typeof FACTORIES)[number])
      ? [existing.location, ...FACTORIES]
      : [...FACTORIES]
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)

    const payload = {
      tag_number: tagNumber.trim(),
      name: name.trim(),
      location,
    }

    const result = existing
      ? await supabase.from('equipment').update(payload).eq('id', existing.id).select('id').single()
      : await supabase
          .from('equipment')
          .insert({
            ...payload,
            equipment_type_id: typeQuery.data!,
            frequency: 'daily',
            next_due_date: todayRiyadh(),
            qr_code: generateQrCode(),
          })
          .select('id')
          .single()

    setBusy(false)
    if (result.error) {
      setError(dbErrorMessage(result.error))
      return
    }
    await queryClient.invalidateQueries({ queryKey: ['equipment-list'] })
    await queryClient.invalidateQueries({ queryKey: ['equipment-detail'] })
    await queryClient.invalidateQueries({ queryKey: ['dashboard-counts'] })
    onSaved?.(result.data.id)
    onClose()
  }

  const loadingType = !existing && typeQuery.isPending
  const typeError = !existing && typeQuery.error

  return (
    <Modal title={existing ? t.equipment.editEquipment : t.equipment.addEquipment} onClose={onClose}>
      {loadingType ? (
        <Spinner />
      ) : typeError ? (
        <ErrorBox message={dbErrorMessage(typeQuery.error)} onRetry={() => void typeQuery.refetch()} />
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label={t.equipment.code}>
            <input
              required
              dir="ltr"
              className={inputCls}
              value={tagNumber}
              onChange={(e) => setTagNumber(e.target.value)}
              placeholder="M-001"
            />
          </Field>
          <Field label={t.equipment.name}>
            <input
              required
              className={inputCls}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مكينة لف — خط 1"
            />
          </Field>
          <Field label={t.equipment.factory}>
            <select
              required
              className={inputCls}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            >
              {locationOptions.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </Field>

          {error && <ErrorBox message={error} />}

          <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
            {busy ? t.common.saving : t.common.save}
          </button>
        </form>
      )}
    </Modal>
  )
}
