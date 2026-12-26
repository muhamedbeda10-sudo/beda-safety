import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import type { WasteCompany } from '../../lib/domain'
import { formatDateOnly, todayRiyadh } from '../../lib/format'
import { fetchCompanies, licenceEnded, licenceEndsSoon } from '../../lib/waste'
import {
  Badge,
  Card,
  EmptyState,
  ErrorBox,
  Field,
  Modal,
  SkeletonList,
  btnPrimary,
  btnQuiet,
  btnSecondary,
  inputCls,
} from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'

function LicenceBadge({ c, today }: { c: WasteCompany; today: string }) {
  if (!c.is_active) return <Badge tone="slate">{t.common.inactive}</Badge>
  if (!c.licence_expires_on) return <Badge tone="slate">{t.waste.noLicenceDate}</Badge>
  if (licenceEnded(c, today)) return <Badge tone="red">{t.waste.ended}</Badge>
  if (licenceEndsSoon(c, today)) return <Badge tone="amber">{t.waste.endsSoon}</Badge>
  return <Badge tone="green">{t.waste.valid}</Badge>
}

function CompanyForm({ company, onClose }: { company: WasteCompany | null; onClose: () => void }) {
  const qc = useQueryClient()
  const [form, setForm] = useState({
    name: company?.name ?? '',
    is_carrier: company?.is_carrier ?? true,
    is_receiver: company?.is_receiver ?? false,
    licence_no: company?.licence_no ?? '',
    licence_expires_on: company?.licence_expires_on ?? '',
    note: company?.note ?? '',
    is_active: company?.is_active ?? true,
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (part: Partial<typeof form>) => setForm((f) => ({ ...f, ...part }))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!form.name.trim()) return setError(t.common.required)
    if (!form.is_carrier && !form.is_receiver) return setError(t.waste.needsRole)
    const row = { ...form, name: form.name.trim(), licence_expires_on: form.licence_expires_on || null }
    setSaving(true)
    // only over the version that was opened: a change made meanwhile is not lost
    const { data, error: err } = company
      ? await supabase
          .from('waste_companies')
          .update(row)
          .eq('id', company.id)
          .eq('updated_at', company.updated_at)
          .select('id')
      : await supabase.from('waste_companies').insert(row).select('id')
    setSaving(false)
    if (err) return setError(err.code === '23505' ? t.waste.companyTaken : dbErrorMessage(err))
    await qc.invalidateQueries({ queryKey: ['waste'] })
    if (data.length === 0) return setError(t.waste.companyChanged)
    void qc.invalidateQueries({ queryKey: ['needs-a-look'] })
    onClose()
  }

  const tick = (key: 'is_carrier' | 'is_receiver' | 'is_active', label: string) => (
    <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-body">
      <input
        type="checkbox"
        className="h-5 w-5 accent-brand"
        checked={form[key]}
        onChange={(e) => set({ [key]: e.target.checked })}
      />
      {label}
    </label>
  )

  return (
    <Modal title={company ? t.waste.editCompany : t.waste.addCompany} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label={`${t.waste.companyName} *`}>
          <input dir="auto" className={inputCls} maxLength={200} value={form.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <div>
          {tick('is_carrier', t.waste.isCarrier)}
          {tick('is_receiver', t.waste.isReceiver)}
        </div>
        <Field label={t.waste.licenceNo}>
          <input dir="auto" className={inputCls} maxLength={100} value={form.licence_no} onChange={(e) => set({ licence_no: e.target.value })} />
        </Field>
        <Field label={t.waste.licenceExpires} hint={t.waste.licenceExpiresHint}>
          <input type="date" className={inputCls} value={form.licence_expires_on} onChange={(e) => set({ licence_expires_on: e.target.value })} />
        </Field>
        <Field label={t.waste.note}>
          <textarea dir="auto" className={`${inputCls} h-auto min-h-20 py-3`} maxLength={1000} value={form.note} onChange={(e) => set({ note: e.target.value })} />
        </Field>
        {company && tick('is_active', t.common.active)}
        {error && <ErrorBox message={error} />}
        <div className="flex gap-2">
          <button type="submit" className={btnPrimary} disabled={saving}>
            {saving ? t.common.saving : t.common.save}
          </button>
          <button type="button" className={btnSecondary} onClick={onClose}>
            {t.common.cancel}
          </button>
        </div>
      </form>
    </Modal>
  )
}

/** Who carries the waste and who receives it. A company is stopped, not deleted. */
export function WasteCompaniesPage() {
  const { can } = useAuth()
  const today = todayRiyadh()
  const mayEdit = can('waste.docs')
  // null: closed; 'new': an empty form
  const [editing, setEditing] = useState<WasteCompany | 'new' | null>(null)
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['waste', 'companies'],
    queryFn: fetchCompanies,
  })

  return (
    <div className="space-y-4">
      {mayEdit && (
        <div className="flex justify-end">
          <button type="button" className={btnPrimary} onClick={() => setEditing('new')}>
            {t.waste.addCompany}
          </button>
        </div>
      )}
      {isPending ? (
        <SkeletonList />
      ) : error ? (
        <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />
      ) : data.length === 0 ? (
        <EmptyState message={t.waste.noCompanies} />
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-hair">
            {data.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className={`font-bold ${c.is_active ? 'text-ink' : 'text-mute'}`}>
                    <bdi>{c.name}</bdi>
                  </p>
                  <p className="text-sm text-mute">
                    {[c.is_carrier && t.waste.isCarrier, c.is_receiver && t.waste.isReceiver]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {(c.licence_no || c.licence_expires_on) && (
                    <p className="text-sm text-body">
                      {c.licence_no && (
                        <>
                          {t.waste.licenceNo} <bdi>{c.licence_no}</bdi>
                          {c.licence_expires_on && ' · '}
                        </>
                      )}
                      {c.licence_expires_on &&
                        `${t.waste.licenceExpires} ${formatDateOnly(c.licence_expires_on)}`}
                    </p>
                  )}
                </div>
                <LicenceBadge c={c} today={today} />
                {mayEdit && (
                  <button type="button" className={btnQuiet} onClick={() => setEditing(c)}>
                    {t.common.edit}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {editing && <CompanyForm company={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
