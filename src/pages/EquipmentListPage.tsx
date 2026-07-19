import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { Equipment, DueStatus } from '../lib/domain'
import { FACTORIES, dueStatus } from '../lib/domain'
import { todayRiyadh, formatDateOnly } from '../lib/format'
import { useAuth } from '../auth/AuthProvider'
import { EquipmentFormModal } from '../components/EquipmentFormModal'
import {
  Card,
  Spinner,
  ErrorBox,
  EmptyState,
  PageHeader,
  Badge,
  inputCls,
  btnPrimary,
} from '../components/ui'
import { t, dbErrorMessage } from '../i18n/ar'

async function fetchEquipment(): Promise<Equipment[]> {
  const { data, error } = await supabase
    .from('equipment')
    .select('*')
    .eq('is_active', true)
    .order('next_due_date')
  if (error) throw error
  return (data ?? []) as Equipment[]
}

const statusTone: Record<DueStatus, 'red' | 'amber' | 'teal' | 'green'> = {
  overdue: 'red',
  due_today: 'amber',
  due_soon: 'teal',
  ok: 'green',
}

export function EquipmentListPage() {
  const { role } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [showAdd, setShowAdd] = useState(false)
  const [search, setSearch] = useState('')

  const factoryFilter = searchParams.get('factory') ?? ''
  const statusFilter = searchParams.get('status') ?? ''

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['equipment-list'],
    queryFn: fetchEquipment,
  })

  const today = todayRiyadh()

  const filtered = useMemo(() => {
    if (!data) return []
    const term = search.trim().toLowerCase()
    return data.filter((eq) => {
      if (factoryFilter && eq.location !== factoryFilter) return false
      if (statusFilter && dueStatus(eq.next_due_date, today) !== statusFilter) return false
      if (
        term &&
        !eq.tag_number.toLowerCase().includes(term) &&
        !eq.name.toLowerCase().includes(term)
      )
        return false
      return true
    })
  }, [data, factoryFilter, statusFilter, search, today])

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    setSearchParams(next, { replace: true })
  }

  const canAdd = role === 'inspector' || role === 'admin'

  return (
    <div className="space-y-4">
      <PageHeader
        title={t.equipment.title}
        action={
          canAdd ? (
            <button type="button" className={btnPrimary} onClick={() => setShowAdd(true)}>
              {t.equipment.addEquipment}
            </button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 gap-2">
        <select
          className={inputCls}
          value={factoryFilter}
          onChange={(e) => setParam('factory', e.target.value)}
        >
          <option value="">
            {t.equipment.factory}: {t.common.all}
          </option>
          {FACTORIES.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
        <select
          className={inputCls}
          value={statusFilter}
          onChange={(e) => setParam('status', e.target.value)}
        >
          <option value="">
            {t.equipment.filterStatus}: {t.common.all}
          </option>
          {(['overdue', 'due_today', 'due_soon', 'ok'] as const).map((s) => (
            <option key={s} value={s}>
              {t.dueStatus[s]}
            </option>
          ))}
        </select>
        <input
          className={`${inputCls} col-span-2`}
          placeholder={t.common.search}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="space-y-2">
          {filtered.map((eq) => {
            const status = dueStatus(eq.next_due_date, today)
            return (
              <Link key={eq.id} to={`/equipment/${eq.id}`} className="block">
                <Card className="transition hover:border-teal-300">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-mono text-sm font-extrabold text-teal-700" dir="ltr">
                        {eq.tag_number}
                      </p>
                      <p className="font-bold text-slate-800">{eq.name}</p>
                      <p className="text-sm text-slate-500">
                        {t.equipment.factory}: {eq.location}
                      </p>
                    </div>
                    <div className="text-left">
                      <Badge tone={statusTone[status]}>{t.dueStatus[status]}</Badge>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatDateOnly(eq.next_due_date)}
                      </p>
                    </div>
                  </div>
                </Card>
              </Link>
            )
          })}
        </div>
      )}

      {showAdd && (
        <EquipmentFormModal
          onClose={() => setShowAdd(false)}
          onSaved={(id) => navigate(`/equipment/${id}/label`)}
        />
      )}
    </div>
  )
}
