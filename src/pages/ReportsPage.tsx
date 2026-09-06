import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { StockLevel } from '../lib/domain'
import { todayRiyadh, formatDateOnly } from '../lib/format'
import { Card, Spinner, ErrorBox, PageHeader, EmptyState, Badge } from '../components/ui'
import { t, dbErrorMessage } from '../i18n/ar'

interface OverdueRow {
  id: string
  tag_number: string
  location: string
  next_due_date: string
  equipment_types: { name: string } | null
}

interface EquipmentLite {
  id: string
  equipment_type_id: string
  frequency: string
  interval_days: number | null
  equipment_types: { name: string } | null
}

interface DeptIssueRow {
  qty: number
  ppe_issues: { employees: { department: string } | null } | null
}

/** Expected inspections per unit over a 30-day window. */
const expectedPerFrequency: Record<string, number> = {
  daily: 30,
  weekly: 4,
  biweekly: 2,
  monthly: 1,
}

async function fetchReports() {
  const today = todayRiyadh()
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString()

  const [overdueRes, equipmentRes, inspectionsRes, stockRes, deptRes] = await Promise.all([
    supabase
      .from('equipment')
      .select('id, tag_number, location, next_due_date, equipment_types(name)')
      .eq('is_active', true)
      .lt('next_due_date', today)
      .order('next_due_date'),
    supabase
      .from('equipment')
      .select('id, equipment_type_id, frequency, interval_days, equipment_types(name)')
      .eq('is_active', true),
    supabase.from('inspections').select('id, equipment_id').gte('inspected_at', since),
    supabase
      .from('v_stock_levels')
      .select('*')
      .eq('below_min', true)
      .eq('item_active', true)
      .order('item_name'),
    supabase
      .from('ppe_issue_lines')
      .select('qty, ppe_issues!inner(issued_at, employees(department))')
      .gte('ppe_issues.issued_at', since),
  ])

  const firstError =
    overdueRes.error ?? equipmentRes.error ?? inspectionsRes.error ?? stockRes.error ?? deptRes.error
  if (firstError) throw firstError

  return {
    today,
    overdue: (overdueRes.data ?? []) as unknown as OverdueRow[],
    equipment: (equipmentRes.data ?? []) as unknown as EquipmentLite[],
    inspections: inspectionsRes.data ?? [],
    belowMin: (stockRes.data ?? []) as StockLevel[],
    deptLines: (deptRes.data ?? []) as unknown as DeptIssueRow[],
  }
}

export function ReportsPage() {
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['reports'],
    queryFn: fetchReports,
  })

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  const { today, overdue, equipment, inspections, belowMin, deptLines } = data

  // ---- report 2: compliance per equipment type (last 30 days) ----
  const doneByEquipment = new Map<string, number>()
  for (const ins of inspections) {
    doneByEquipment.set(ins.equipment_id, (doneByEquipment.get(ins.equipment_id) ?? 0) + 1)
  }
  const complianceByType = new Map<string, { name: string; due: number; done: number }>()
  for (const eq of equipment) {
    const entry = complianceByType.get(eq.equipment_type_id) ?? {
      name: eq.equipment_types?.name ?? '—',
      due: 0,
      done: 0,
    }
    entry.due +=
      eq.frequency === 'every_n_days'
        ? Math.max(1, Math.round(30 / Math.max(eq.interval_days ?? 30, 1)))
        : (expectedPerFrequency[eq.frequency] ?? 1)
    entry.done += doneByEquipment.get(eq.id) ?? 0
    complianceByType.set(eq.equipment_type_id, entry)
  }
  const compliance = [...complianceByType.values()].sort((a, b) => a.name.localeCompare(b.name, 'ar'))

  // ---- report 4: PPE issued per department (last 30 days) ----
  const byDept = new Map<string, { qty: number; count: number }>()
  for (const line of deptLines) {
    const dept = line.ppe_issues?.employees?.department ?? '—'
    const entry = byDept.get(dept) ?? { qty: 0, count: 0 }
    entry.qty += line.qty
    entry.count += 1
    byDept.set(dept, entry)
  }
  const deptRows = [...byDept.entries()].sort((a, b) => b[1].qty - a[1].qty)

  const daysLate = (dueDate: string) =>
    Math.max(1, Math.round((new Date(today).getTime() - new Date(dueDate).getTime()) / 86_400_000))

  return (
    <div className="space-y-6">
      <PageHeader title={t.reports.title} />

      {/* 1 — overdue inspections */}
      <section className="space-y-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-700">
          {t.reports.overdueTitle}
          <Badge tone={overdue.length > 0 ? 'red' : 'green'}>{overdue.length}</Badge>
        </h2>
        {overdue.length === 0 ? (
          <EmptyState message={t.reports.empty} />
        ) : (
          <Card className="divide-y divide-slate-100 p-0">
            {overdue.map((eq) => (
              <div key={eq.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <div>
                  <p className="font-bold text-slate-800">
                    <span className="font-mono text-teal-700">{eq.tag_number}</span> ·{' '}
                    {eq.equipment_types?.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {eq.location} — {formatDateOnly(eq.next_due_date)}
                  </p>
                </div>
                <Badge tone="red">
                  {t.reports.daysLate}: {daysLate(eq.next_due_date)}
                </Badge>
              </div>
            ))}
          </Card>
        )}
      </section>

      {/* 2 — compliance per type */}
      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-700">{t.reports.complianceTitle}</h2>
        {compliance.length === 0 ? (
          <EmptyState message={t.reports.empty} />
        ) : (
          <Card className="space-y-3">
            {compliance.map((row) => {
              const pct = row.due === 0 ? 100 : Math.min(100, Math.round((row.done / row.due) * 100))
              return (
                <div key={row.name}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span className="font-bold text-slate-700">{row.name}</span>
                    <span className="text-slate-500">
                      {t.reports.done}: <b>{row.done}</b> / {t.reports.due}: <b>{row.due}</b> ({pct}
                      %)
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full ${
                        pct >= 90 ? 'bg-emerald-500' : pct >= 60 ? 'bg-amber-500' : 'bg-red-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </Card>
        )}
      </section>

      {/* 3 — stock below minimum */}
      <section className="space-y-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-700">
          {t.reports.belowMinTitle}
          <Badge tone={belowMin.length > 0 ? 'amber' : 'green'}>{belowMin.length}</Badge>
        </h2>
        {belowMin.length === 0 ? (
          <EmptyState message={t.reports.empty} />
        ) : (
          <Card className="divide-y divide-slate-100 p-0">
            {belowMin.map((l) => (
              <div
                key={l.variant_id}
                className="flex items-center justify-between px-4 py-2.5 text-sm"
              >
                <p className="font-bold text-slate-800">
                  {l.item_name} — {l.size_label}
                </p>
                <p className="text-slate-600">
                  <b className="text-amber-700">{l.current_qty}</b> / {l.min_stock}
                </p>
              </div>
            ))}
          </Card>
        )}
      </section>

      {/* 4 — PPE issued per department */}
      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-700">{t.reports.byDeptTitle}</h2>
        {deptRows.length === 0 ? (
          <EmptyState message={t.reports.empty} />
        ) : (
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-3 py-2.5 text-start font-bold">{t.reports.dept}</th>
                  <th className="px-3 py-2.5 text-center font-bold">{t.reports.issueCount}</th>
                  <th className="px-3 py-2.5 text-center font-bold">{t.reports.totalQty}</th>
                </tr>
              </thead>
              <tbody>
                {deptRows.map(([dept, row]) => (
                  <tr key={dept} className="border-b border-slate-100 last:border-0">
                    <td className="px-3 py-2.5 font-semibold text-slate-800">{dept}</td>
                    <td className="px-3 py-2.5 text-center text-slate-600">{row.count}</td>
                    <td className="px-3 py-2.5 text-center font-extrabold text-slate-800">
                      {row.qty}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </section>
    </div>
  )
}
