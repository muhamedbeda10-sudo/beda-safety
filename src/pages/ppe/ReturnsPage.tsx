import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { Employee, LineStatus } from '../../lib/domain'
import { formatDateTime } from '../../lib/format'
import {
  Card,
  Spinner,
  ErrorBox,
  PageHeader,
  EmptyState,
  Field,
  inputCls,
} from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'

interface OutstandingLine {
  id: string
  qty: number
  ppe_variants: {
    size_label: string
    ppe_items: { name: string; unit: string; is_returnable: boolean } | null
  } | null
  ppe_issues: { issued_at: string; employee_id: string } | null
}

async function fetchOutstanding(employeeId: string): Promise<OutstandingLine[]> {
  // returnable lines still open for this employee
  const { data, error } = await supabase
    .from('ppe_issue_lines')
    .select(
      'id, qty, ppe_variants(size_label, ppe_items(name, unit, is_returnable)), ppe_issues!inner(issued_at, employee_id)',
    )
    .eq('status', 'issued')
    .eq('ppe_issues.employee_id', employeeId)
    .order('created_at', { ascending: false })
  if (error) throw error
  const lines = (data ?? []) as unknown as OutstandingLine[]
  return lines.filter((l) => l.ppe_variants?.ppe_items?.is_returnable)
}

const confirmText: Record<Exclude<LineStatus, 'issued'>, string> = {
  returned: t.returns.confirmReturned,
  damaged: t.returns.confirmDamaged,
  lost: t.returns.confirmLost,
}

export function ReturnsPage() {
  const queryClient = useQueryClient()
  const [employeeId, setEmployeeId] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyLine, setBusyLine] = useState<string | null>(null)

  const employeesQuery = useQuery({
    queryKey: ['employees-active'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('employees')
        .select('*')
        .eq('is_active', true)
        .order('name')
      if (error) throw error
      return (data ?? []) as Employee[]
    },
  })

  const outstandingQuery = useQuery({
    queryKey: ['ppe-outstanding', employeeId],
    queryFn: () => fetchOutstanding(employeeId),
    enabled: !!employeeId,
  })

  async function onAction(lineId: string, status: Exclude<LineStatus, 'issued'>) {
    if (!window.confirm(confirmText[status])) return
    setActionError(null)
    setBusyLine(lineId)
    const { error } = await supabase.rpc('fn_return_ppe_line', {
      p_line_id: lineId,
      p_status: status,
    })
    setBusyLine(null)
    if (error) {
      setActionError(dbErrorMessage(error))
      return
    }
    await queryClient.invalidateQueries({ queryKey: ['ppe-outstanding', employeeId] })
    await queryClient.invalidateQueries({ queryKey: ['ppe-stock'] })
    await queryClient.invalidateQueries({ queryKey: ['dashboard-counts'] })
  }

  if (employeesQuery.isPending) return <Spinner />
  if (employeesQuery.error)
    return (
      <ErrorBox
        message={dbErrorMessage(employeesQuery.error)}
        onRetry={() => void employeesQuery.refetch()}
      />
    )

  return (
    <div className="space-y-4">
      <PageHeader title={t.returns.title} />

      <Card>
        <Field label={t.issue.employee}>
          <select
            className={inputCls}
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
          >
            <option value="">{t.returns.pickEmployee}</option>
            {employeesQuery.data.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name}
                {emp.factory ? ` — ${emp.factory}` : ''} ({emp.department})
              </option>
            ))}
          </select>
        </Field>
      </Card>

      {actionError && <ErrorBox message={actionError} />}

      {employeeId && (
        <>
          <h2 className="text-base font-bold text-slate-700">{t.returns.outstanding}</h2>
          {outstandingQuery.isPending ? (
            <Spinner />
          ) : outstandingQuery.error ? (
            <ErrorBox
              message={dbErrorMessage(outstandingQuery.error)}
              onRetry={() => void outstandingQuery.refetch()}
            />
          ) : outstandingQuery.data.length === 0 ? (
            <EmptyState message={t.returns.noOutstanding} />
          ) : (
            outstandingQuery.data.map((line) => (
              <Card key={line.id}>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-800">
                      {line.ppe_variants?.ppe_items?.name} — {line.ppe_variants?.size_label}
                    </p>
                    <p className="text-sm text-slate-500">
                      {t.common.quantity}: {line.qty} {line.ppe_variants?.ppe_items?.unit}
                    </p>
                    {line.ppe_issues && (
                      <p className="text-xs text-slate-400">
                        {t.returns.issuedAt}: {formatDateTime(line.ppe_issues.issued_at)}
                      </p>
                    )}
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={busyLine === line.id}
                    className="rounded-lg bg-emerald-600 px-2 py-2.5 text-sm font-extrabold text-white active:scale-[0.97] disabled:opacity-50"
                    onClick={() => void onAction(line.id, 'returned')}
                  >
                    {t.returns.markReturned}
                  </button>
                  <button
                    type="button"
                    disabled={busyLine === line.id}
                    className="rounded-lg bg-amber-500 px-2 py-2.5 text-sm font-extrabold text-white active:scale-[0.97] disabled:opacity-50"
                    onClick={() => void onAction(line.id, 'damaged')}
                  >
                    {t.returns.markDamaged}
                  </button>
                  <button
                    type="button"
                    disabled={busyLine === line.id}
                    className="rounded-lg bg-red-600 px-2 py-2.5 text-sm font-extrabold text-white active:scale-[0.97] disabled:opacity-50"
                    onClick={() => void onAction(line.id, 'lost')}
                  >
                    {t.returns.markLost}
                  </button>
                </div>
              </Card>
            ))
          )}
        </>
      )}
    </div>
  )
}
