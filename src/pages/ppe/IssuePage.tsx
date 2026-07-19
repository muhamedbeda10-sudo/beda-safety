import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { Employee, IssueLineInput, StockLevel } from '../../lib/domain'
import type { Json } from '../../lib/database.types'
import {
  Card,
  Spinner,
  ErrorBox,
  PageHeader,
  EmptyState,
  Field,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'

async function fetchIssueData() {
  const [empRes, levelsRes] = await Promise.all([
    supabase.from('employees').select('*').eq('is_active', true).order('name'),
    supabase
      .from('v_stock_levels')
      .select('*')
      .eq('item_active', true)
      .order('item_name')
      .order('size_label'),
  ])
  if (empRes.error) throw empRes.error
  if (levelsRes.error) throw levelsRes.error
  return {
    employees: (empRes.data ?? []) as Employee[],
    levels: (levelsRes.data ?? []) as StockLevel[],
  }
}

interface DraftLine {
  key: number
  itemId: string
  variantId: string
  qty: string
}

export function IssuePage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['ppe-issue-data'],
    queryFn: fetchIssueData,
  })

  const [employeeId, setEmployeeId] = useState('')
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<DraftLine[]>([])
  const [nextKey, setNextKey] = useState(1)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const items = useMemo(() => {
    if (!data) return []
    const seen = new Map<string, string>()
    for (const l of data.levels) {
      if (l.item_id && l.item_name && !seen.has(l.item_id)) seen.set(l.item_id, l.item_name)
    }
    return [...seen.entries()].map(([id, name]) => ({ id, name }))
  }, [data])

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  const levelByVariant = new Map(data.levels.map((l) => [l.variant_id, l]))

  function addLine() {
    setLines((prev) => [...prev, { key: nextKey, itemId: '', variantId: '', qty: '1' }])
    setNextKey((k) => k + 1)
  }

  function updateLine(key: number, patch: Partial<DraftLine>) {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  }

  function removeLine(key: number) {
    setLines((prev) => prev.filter((l) => l.key !== key))
  }

  const validLines = lines.filter((l) => l.variantId && Number(l.qty) > 0)
  const hasStockProblem = validLines.some((l) => {
    const level = levelByVariant.get(l.variantId)
    return !level || Number(l.qty) > (level.current_qty ?? 0)
  })
  const canSubmit = !!employeeId && validLines.length > 0 && validLines.length === lines.length && !hasStockProblem

  async function onSubmit() {
    if (!canSubmit) return
    setSubmitError(null)
    setBusy(true)

    const payload: IssueLineInput[] = validLines.map((l) => ({
      ppe_variant_id: l.variantId,
      qty: Number(l.qty),
    }))

    const { data: issueId, error: rpcErr } = await supabase.rpc('fn_issue_ppe', {
      p_employee_id: employeeId,
      p_lines: payload as unknown as Json,
      p_note: note.trim() || undefined,
    })

    setBusy(false)
    if (rpcErr) {
      setSubmitError(dbErrorMessage(rpcErr))
      return
    }
    await queryClient.invalidateQueries({ queryKey: ['ppe-stock'] })
    await queryClient.invalidateQueries({ queryKey: ['ppe-issue-data'] })
    await queryClient.invalidateQueries({ queryKey: ['dashboard-counts'] })
    navigate(`/ppe/issues/${issueId}/slip`)
  }

  return (
    <div className="space-y-4">
      <PageHeader title={t.issue.title} />

      <Card>
        <Field label={t.issue.employee}>
          <select
            required
            className={inputCls}
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
          >
            <option value="">{t.issue.pickEmployee}</option>
            {data.employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.emp_code} — {emp.name} ({emp.department})
              </option>
            ))}
          </select>
        </Field>
      </Card>

      {lines.length === 0 ? (
        <EmptyState message={t.issue.noLines} />
      ) : (
        lines.map((line) => {
          const variants = data.levels.filter((l) => l.item_id === line.itemId)
          const level = line.variantId ? levelByVariant.get(line.variantId) : undefined
          const qtyNum = Number(line.qty)
          const overStock = !!level && qtyNum > (level.current_qty ?? 0)
          return (
            <Card key={line.key}>
              <div className="grid grid-cols-2 gap-2">
                <Field label={t.issue.item}>
                  <select
                    className={inputCls}
                    value={line.itemId}
                    onChange={(e) =>
                      updateLine(line.key, { itemId: e.target.value, variantId: '' })
                    }
                  >
                    <option value="">—</option>
                    {items.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t.issue.size}>
                  <select
                    className={inputCls}
                    value={line.variantId}
                    onChange={(e) => updateLine(line.key, { variantId: e.target.value })}
                    disabled={!line.itemId}
                  >
                    <option value="">—</option>
                    {variants.map((v) => (
                      <option
                        key={v.variant_id}
                        value={v.variant_id!}
                        disabled={(v.current_qty ?? 0) <= 0}
                      >
                        {v.size_label} ({t.issue.available}: {v.current_qty})
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t.issue.qty}>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    className={inputCls}
                    value={line.qty}
                    onChange={(e) => updateLine(line.key, { qty: e.target.value })}
                  />
                </Field>
                <div className="flex items-end justify-end">
                  <button
                    type="button"
                    className="pb-2 text-sm font-bold text-red-600"
                    onClick={() => removeLine(line.key)}
                  >
                    {t.common.delete}
                  </button>
                </div>
              </div>
              {overStock && (
                <p className="mt-2 rounded-lg bg-red-50 p-2 text-sm font-bold text-red-700">
                  {t.issue.insufficient} — {t.issue.available}: {level?.current_qty}
                </p>
              )}
            </Card>
          )
        })
      )}

      <button type="button" className={`${btnSecondary} w-full`} onClick={addLine}>
        + {t.issue.addLine}
      </button>

      <Card>
        <Field label={t.common.note}>
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </Card>

      {submitError && <ErrorBox message={submitError} />}

      <button
        type="button"
        className={`${btnPrimary} w-full py-3.5 text-lg`}
        disabled={!canSubmit || busy}
        onClick={() => void onSubmit()}
      >
        {busy ? t.common.saving : t.issue.submit}
      </button>
    </div>
  )
}
