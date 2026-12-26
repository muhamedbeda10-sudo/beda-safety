import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { Equipment, DueStatus } from '../lib/domain'
import { FACTORIES, dueStatus, scheduleSummary } from '../lib/domain'
import { todayRiyadh, formatDateOnly } from '../lib/format'
import { useAuth } from '../auth/AuthProvider'
import { EquipmentFormModal } from '../components/EquipmentFormModal'
import {
  SkeletonList,
  ErrorBox,
  EmptyState,
  PageHeader,
  Badge,
  Chip,
  inputCls,
  btnPrimary,
  btnSecondary,
  selectCls,
} from '../components/ui'
import { t, dbErrorMessage } from '../i18n/ar'

async function fetchEquipment(): Promise<Equipment[]> {
  // inactive units are included (badged) so they can be found and reactivated
  const { data, error } = await supabase
    .from('equipment')
    .select('*')
    .order('is_active', { ascending: false })
    .order('next_due_date')
  if (error) throw error
  return (data ?? []) as Equipment[]
}

const statusTone: Record<DueStatus, 'red' | 'orange' | 'amber' | 'green'> = {
  overdue: 'red',
  due_today: 'orange',
  due_soon: 'amber',
  ok: 'green',
}

/** The status filter's value for stopped units, beside the due statuses. */
const INACTIVE = 'inactive'
/** And for wires a check has rejected. */
const OUT = 'out_of_service'
const statusLabel = (st: string) =>
  st === INACTIVE ? t.common.inactive : st === OUT ? t.outOfService.badge : t.dueStatus[st]

const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

export function EquipmentListPage() {
  const { can } = useAuth()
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
    // every word must appear somewhere in the unit, so "co2 f3" narrows down
    const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return data.filter((eq) => {
      if (factoryFilter && eq.location !== factoryFilter) return false
      if (statusFilter === INACTIVE) {
        if (eq.is_active) return false
      } else if (statusFilter === OUT) {
        if (!eq.is_active || !eq.out_of_service_at) return false
      } else if (
        statusFilter &&
        (!eq.is_active || !!eq.out_of_service_at || dueStatus(eq.next_due_date, today) !== statusFilter)
      )
        return false
      if (terms.length) {
        const haystack = [
          eq.tag_number,
          eq.name,
          eq.area,
          eq.location,
          eq.serial_no,
          eq.model,
          eq.ext_type,
          eq.capacity,
        ]
          .join(' ')
          .toLowerCase()
        if (!terms.every((w) => haystack.includes(w))) return false
      }
      return true
    })
  }, [data, factoryFilter, statusFilter, search, today])

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    setSearchParams(next, { replace: true })
  }

  const canAdd = can('equipment.manage')
  const canPrint = can('equipment.print_labels')

  return (
    <div className="space-y-4">
      <PageHeader
        title={t.equipment.title}
        subtitle={
          data
            ? filtered.length === data.length
              ? `${data.length} ${t.equipment.units}`
              : `${filtered.length} ${t.common.of} ${data.length}`
            : undefined
        }
        action={
          canAdd || canPrint ? (
            <div className="flex flex-wrap gap-2">
              {canPrint && (
                <Link to="/equipment/labels" className={btnSecondary}>
                  {t.qrSheet.open}
                </Link>
              )}
              {canAdd && (
                <button type="button" className={btnPrimary} onClick={() => setShowAdd(true)}>
                  <svg viewBox="0 0 24 24" {...s} className="h-5 w-5">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                  {t.equipment.addEquipment}
                </button>
              )}
            </div>
          ) : undefined
        }
      />

      {/* sticky filter bar */}
      <div className="sticky top-16 z-20 -mx-4 space-y-2.5 bg-sunken/90 px-4 py-2 backdrop-blur">
        <div className="relative">
          <svg viewBox="0 0 24 24" {...s} className="pointer-events-none absolute inset-y-0 start-3.5 my-auto h-5 w-5 text-faint">
            <path d="m21 21-4.3-4.3M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z" />
          </svg>
          <input
            type="search"
            className={`${inputCls} ps-11 pe-10`}
            placeholder={t.equipment.searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={t.equipment.searchPlaceholder}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label={t.common.close}
              className="absolute inset-y-0 end-2 my-auto flex h-7 w-7 items-center justify-center rounded-full text-faint transition hover:bg-raised hover:text-body"
            >
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
                <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
              </svg>
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <select aria-label={t.equipment.factory} className={selectCls} value={factoryFilter} onChange={(e) => setParam('factory', e.target.value)}>
            <option value="">{t.equipment.factory}: {t.common.all}</option>
            {FACTORIES.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
          <select aria-label={t.equipment.filterStatus} className={selectCls} value={statusFilter} onChange={(e) => setParam('status', e.target.value)}>
            <option value="">{t.equipment.filterStatus}: {t.common.all}</option>
            {(['overdue', 'due_today', 'due_soon', 'ok'] as const).map((st) => (
              <option key={st} value={st}>{t.dueStatus[st]}</option>
            ))}
            <option value={OUT}>{t.outOfService.badge}</option>
            <option value={INACTIVE}>{t.common.inactive}</option>
          </select>
        </div>
        {(factoryFilter || statusFilter) && (
          <div className="flex flex-wrap gap-2">
            {factoryFilter && <Chip onRemove={() => setParam('factory', '')}>{factoryFilter}</Chip>}
            {statusFilter && <Chip onRemove={() => setParam('status', '')}>{statusLabel(statusFilter)}</Chip>}
          </div>
        )}
      </div>

      {isPending ? (
        <SkeletonList rows={5} />
      ) : error ? (
        <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />
      ) : filtered.length === 0 ? (
        <EmptyState message={search.trim() ? t.equipment.noMatches : undefined} />
      ) : (
        <div className="space-y-3">
          {filtered.map((eq) => {
            const status = dueStatus(eq.next_due_date, today)
            const overdue = eq.is_active && status === 'overdue'
            return (
              <Link key={eq.id} to={`/equipment/${eq.id}`} className="block">
                <div
                  className={`rounded-2xl border bg-surface p-4 shadow-soft transition active:scale-[0.99] ${
                    overdue ? 'border-danger/20 ring-1 ring-danger/20' : 'border-hair'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${overdue ? 'bg-danger-tint text-danger' : 'bg-brand-tint text-accent'}`}>
                      <svg viewBox="0 0 24 24" {...s} className="h-6 w-6">
                        <path d="M3 8l9-5 9 5v8l-9 5-9-5V8Zm9 5 9-5M12 13 3 8m9 5v8" />
                      </svg>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold text-ink">{eq.name}</p>
                      <p className="mt-0.5 font-mono text-xs text-faint" dir="ltr">
                        {eq.tag_number} · {eq.location}
                        {eq.area ? ` · ${eq.area}` : ''}
                      </p>
                    </div>
                    {eq.is_active && eq.out_of_service_at ? (
                      <Badge tone="red">{t.outOfService.badge}</Badge>
                    ) : eq.is_active ? (
                      <Badge tone={statusTone[status]}>{t.dueStatus[status]}</Badge>
                    ) : (
                      <Badge tone="slate">{t.common.inactive}</Badge>
                    )}
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-hair pt-2.5 text-xs">
                    <span className="text-mute">
                      {t.equipment.nextDue}: <b className="text-body">{formatDateOnly(eq.next_due_date)}</b>
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-semibold text-mute">
                      <svg viewBox="0 0 24 24" {...s} className="h-4 w-4">
                        <path d="M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                      </svg>
                      {scheduleSummary(eq, { frequency: t.frequency, weekdays: t.weekdays })}
                    </span>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      )}

      {showAdd && (
        <EquipmentFormModal
          onClose={() => setShowAdd(false)}
          // the label is only for who may print it; the others see the unit they saved
          onSaved={(id) => navigate(canPrint ? `/equipment/${id}/label` : `/equipment/${id}`)}
        />
      )}
    </div>
  )
}
