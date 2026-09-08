import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { Employee, IssueLineInput, PpeRequestLineRow, StockLevel } from '../../lib/domain'
import type { Json } from '../../lib/database.types'
import { formatDateTime } from '../../lib/format'
import {
  Card,
  Spinner,
  ErrorBox,
  PageHeader,
  EmptyState,
  Badge,
  Modal,
  Field,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'

const ALL = '__all__'

const TONE: Record<string, 'amber' | 'teal' | 'green' | 'slate'> = {
  pending: 'amber',
  approved: 'teal',
  done: 'green',
  rejected: 'slate',
  cancelled: 'slate',
}

async function fetchRequests() {
  const { data, error } = await supabase
    .from('v_ppe_request_lines')
    .select('*')
    .order('requested_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as PpeRequestLineRow[]
}

async function fetchPickData() {
  const [empRes, levelsRes] = await Promise.all([
    supabase.from('employees').select('*').eq('is_active', true).order('name'),
    supabase
      .from('v_stock_levels')
      .select('*')
      .eq('item_active', true)
      .order('item_name')
      .order('type_name')
      .order('size_label'),
  ])
  if (empRes.error) throw empRes.error
  if (levelsRes.error) throw levelsRes.error
  return {
    employees: (empRes.data ?? []) as Employee[],
    levels: (levelsRes.data ?? []) as StockLevel[],
  }
}

/** A request groups its lines; the view returns one row per line. */
interface Grouped {
  id: string
  docNo: number
  status: string
  employee: string
  department: string
  factory: string
  requestedAt: string
  requestedBy: string
  note: string | null
  rejectReason: string | null
  lines: PpeRequestLineRow[]
  cost: number
  qty: number
}

function group(rows: PpeRequestLineRow[]): Grouped[] {
  const byId = new Map<string, Grouped>()
  for (const r of rows) {
    if (!r.request_id) continue
    let g = byId.get(r.request_id)
    if (!g) {
      g = {
        id: r.request_id,
        docNo: r.doc_no ?? 0,
        status: r.status ?? 'pending',
        employee: r.employee_name ?? '—',
        department: r.department ?? '',
        factory: r.factory ?? '',
        requestedAt: r.requested_at ?? '',
        requestedBy: r.requested_by_name ?? '',
        note: r.request_note,
        rejectReason: r.reject_reason,
        lines: [],
        cost: 0,
        qty: 0,
      }
      byId.set(r.request_id, g)
    }
    g.lines.push(r)
    g.cost += Number(r.line_cost ?? 0)
    g.qty += r.qty ?? 0
  }
  return [...byId.values()]
}

function NewRequestModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const { data, isPending, error } = useQuery({ queryKey: ['request-pick'], queryFn: fetchPickData })

  const [employeeId, setEmployeeId] = useState('')
  const [empSearch, setEmpSearch] = useState('')
  const [department, setDepartment] = useState('')
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<{ key: number; itemId: string; type: string; variantId: string; qty: string }[]>([])
  const [nextKey, setNextKey] = useState(1)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const matches = useMemo(() => {
    const term = empSearch.trim().toLowerCase()
    if (!term) return []
    return (data?.employees ?? [])
      .filter(
        (e) =>
          e.name.toLowerCase().includes(term) ||
          (e.emp_code ?? '').toLowerCase().includes(term) ||
          e.department.toLowerCase().includes(term),
      )
      .slice(0, 10)
  }, [data, empSearch])

  const items = useMemo(() => {
    const seen = new Map<string, string>()
    for (const l of data?.levels ?? []) {
      if (l.item_id && l.item_name && !seen.has(l.item_id)) seen.set(l.item_id, l.item_name)
    }
    return [...seen.entries()].map(([id, name]) => ({ id, name }))
  }, [data])

  if (isPending) return <Modal title={t.requests.newTitle} onClose={onClose}><Spinner /></Modal>
  if (error)
    return (
      <Modal title={t.requests.newTitle} onClose={onClose}>
        <ErrorBox message={dbErrorMessage(error)} />
      </Modal>
    )

  const employee = data.employees.find((e) => e.id === employeeId)
  const levelBy = new Map(data.levels.map((l) => [l.variant_id, l]))

  /** Types offered for an item, and sizes for an item+type. */
  const typesOf = (itemId: string) =>
    [...new Set(data.levels.filter((l) => l.item_id === itemId).map((l) => l.type_name ?? ''))]
  const sizesOf = (itemId: string, type: string) =>
    data.levels.filter((l) => l.item_id === itemId && (l.type_name ?? '') === type)

  function setLine(key: number, patch: Partial<{ itemId: string; type: string; variantId: string; qty: string }>) {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  }

  /** Collapse a level that offers exactly one choice, so PPE stays two clicks. */
  function pickItem(key: number, itemId: string) {
    const types = typesOf(itemId)
    const type = types.length === 1 ? types[0] : ''
    const sizes = type !== '' || types.length === 1 ? sizesOf(itemId, type) : []
    setLine(key, {
      itemId,
      type,
      variantId: sizes.length === 1 ? (sizes[0].variant_id ?? '') : '',
    })
  }

  function pickType(key: number, itemId: string, type: string) {
    const sizes = sizesOf(itemId, type)
    setLine(key, { type, variantId: sizes.length === 1 ? (sizes[0].variant_id ?? '') : '' })
  }

  const valid = lines.filter((l) => l.variantId && Number(l.qty) > 0)
  const total = valid.reduce((sum, l) => {
    const lvl = levelBy.get(l.variantId)
    return sum + Number(lvl?.unit_price ?? 0) * Number(l.qty)
  }, 0)
  const canSubmit = !!employeeId && valid.length > 0 && valid.length === lines.length

  async function onSubmit() {
    if (!canSubmit) return
    setSubmitError(null)
    setBusy(true)
    const payload: IssueLineInput[] = valid.map((l) => ({
      ppe_variant_id: l.variantId,
      qty: Number(l.qty),
    }))
    const { error: rpcErr } = await supabase.rpc('fn_create_ppe_request', {
      p_employee_id: employeeId,
      p_lines: payload as unknown as Json,
      p_department: department.trim() || undefined,
      p_note: note.trim() || undefined,
    })
    setBusy(false)
    if (rpcErr) {
      setSubmitError(dbErrorMessage(rpcErr))
      return
    }
    await queryClient.invalidateQueries({ queryKey: ['ppe-requests'] })
    onClose()
  }

  return (
    <Modal title={t.requests.newTitle} onClose={onClose}>
      <div className="space-y-4">
        {employee ? (
          <div className="flex items-start justify-between gap-3 rounded-xl bg-slate-50 p-3">
            <div className="min-w-0">
              <p className="font-bold text-slate-800">{employee.name}</p>
              <p className="text-sm text-slate-500">
                {employee.factory && `${employee.factory} · `}
                {employee.department}
              </p>
            </div>
            <button
              type="button"
              className="shrink-0 text-sm font-bold text-teal-700"
              onClick={() => {
                setEmployeeId('')
                setEmpSearch('')
              }}
            >
              {t.issue.changeEmployee}
            </button>
          </div>
        ) : (
          <Field label={t.issue.employee} hint={t.issue.searchHint}>
            <input
              className={inputCls}
              placeholder={t.issue.pickEmployee}
              value={empSearch}
              onChange={(e) => setEmpSearch(e.target.value)}
            />
            {matches.length > 0 && (
              <ul className="mt-2 max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-xl ring-1 ring-slate-200">
                {matches.map((emp) => (
                  <li key={emp.id}>
                    <button
                      type="button"
                      className="w-full px-3 py-2 text-start hover:bg-slate-50"
                      onClick={() => {
                        setEmployeeId(emp.id)
                        setDepartment(emp.department)
                      }}
                    >
                      <span className="block font-semibold text-slate-800">{emp.name}</span>
                      <span className="block text-xs text-slate-500">
                        {emp.factory && `${emp.factory} · `}
                        {emp.department}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Field>
        )}

        <Field label={t.requests.department} hint={t.requests.departmentHint}>
          <input
            className={inputCls}
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
          />
        </Field>

        <div className="space-y-2">
          {lines.map((line) => {
            const types = line.itemId ? typesOf(line.itemId) : []
            const sizes = line.itemId ? sizesOf(line.itemId, line.type) : []
            const lvl = line.variantId ? levelBy.get(line.variantId) : undefined
            const short = !!lvl && Number(line.qty) > (lvl.available_qty ?? 0)
            return (
              <div key={line.key} className="rounded-xl bg-slate-50 p-3">
                <div className="grid grid-cols-2 gap-2">
                  <Field label={t.issue.item}>
                    <select
                      className={inputCls}
                      value={line.itemId}
                      onChange={(e) => pickItem(line.key, e.target.value)}
                    >
                      <option value="">—</option>
                      {items.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  {types.length > 1 && (
                    <Field label={t.requests.type}>
                      <select
                        className={inputCls}
                        value={line.type}
                        onChange={(e) => pickType(line.key, line.itemId, e.target.value)}
                      >
                        <option value="">—</option>
                        {types.map((ty) => (
                          <option key={ty} value={ty}>
                            {ty || '—'}
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}
                  {sizes.length > 1 && (
                    <Field label={t.issue.size}>
                      <select
                        className={inputCls}
                        value={line.variantId}
                        onChange={(e) => setLine(line.key, { variantId: e.target.value })}
                      >
                        <option value="">—</option>
                        {sizes.map((s) => (
                          <option key={s.variant_id} value={s.variant_id!}>
                            {s.size_label} ({t.requests.available}: {s.available_qty})
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}
                  <Field label={t.issue.qty}>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      className={inputCls}
                      value={line.qty}
                      onChange={(e) => setLine(line.key, { qty: e.target.value })}
                    />
                  </Field>
                </div>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className={short ? 'font-bold text-amber-700' : 'text-slate-500'}>
                    {lvl
                      ? `${t.requests.available}: ${lvl.available_qty} · ${t.requests.price}: ${Number(lvl.unit_price ?? 0).toFixed(2)}`
                      : ''}
                  </span>
                  <button
                    type="button"
                    className="font-bold text-red-600"
                    onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                  >
                    {t.common.delete}
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        <button
          type="button"
          className={`${btnSecondary} w-full`}
          onClick={() => {
            setLines((prev) => [...prev, { key: nextKey, itemId: '', type: '', variantId: '', qty: '1' }])
            setNextKey((k) => k + 1)
          }}
        >
          + {t.issue.addLine}
        </button>

        <Field label={t.common.note}>
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>

        {total > 0 && (
          <p className="rounded-xl bg-teal-50 p-3 text-sm font-bold text-teal-800">
            {t.requests.estimatedCost}: {total.toFixed(2)}
          </p>
        )}
        {submitError && <ErrorBox message={submitError} />}
        <button
          type="button"
          className={`${btnPrimary} w-full`}
          disabled={!canSubmit || busy}
          onClick={() => void onSubmit()}
        >
          {busy ? t.common.saving : t.requests.submit}
        </button>
      </div>
    </Modal>
  )
}

export function RequestsPage() {
  const queryClient = useQueryClient()
  const [showNew, setShowNew] = useState(false)
  const [status, setStatus] = useState(ALL)
  const [open, setOpen] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['ppe-requests'],
    queryFn: fetchRequests,
  })

  const requests = useMemo(() => group(data ?? []), [data])
  const shown = requests.filter((r) => status === ALL || r.status === status)
  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const r of requests) c[r.status] = (c[r.status] ?? 0) + 1
    return c
  }, [requests])

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  async function act(id: string, fn: string, args: Record<string, unknown> = {}) {
    setActionError(null)
    setBusyId(id)
    const { error: err } = await supabase.rpc(fn as 'fn_approve_ppe_request', {
      p_request_id: id,
      ...args,
    })
    setBusyId(null)
    if (err) {
      setActionError(dbErrorMessage(err))
      return
    }
    await refetch()
    await queryClient.invalidateQueries({ queryKey: ['ppe-stock'] })
    await queryClient.invalidateQueries({ queryKey: ['store-report'] })
    await queryClient.invalidateQueries({ queryKey: ['dashboard-counts'] })
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t.requests.title}
        subtitle={t.requests.subtitle}
        action={
          <button type="button" className={btnPrimary} onClick={() => setShowNew(true)}>
            {t.requests.newTitle}
          </button>
        }
      />

      <div className="flex flex-wrap gap-1.5">
        {[ALL, 'pending', 'approved', 'done', 'rejected', 'cancelled'].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatus(s)}
            className={`rounded-xl px-3 py-1.5 text-sm font-bold transition ${
              status === s ? 'bg-teal-700 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'
            }`}
          >
            {s === ALL ? t.common.all : t.requests.status[s]}
            {s !== ALL && counts[s] ? ` (${counts[s]})` : ''}
          </button>
        ))}
      </div>

      {actionError && <ErrorBox message={actionError} />}
      {shown.length === 0 && <EmptyState message={t.requests.empty} />}

      <div className="space-y-2">
        {shown.map((r) => (
          <Card key={r.id}>
            <button
              type="button"
              className="flex w-full items-start justify-between gap-3 text-start"
              onClick={() => setOpen(open === r.id ? null : r.id)}
            >
              <div className="min-w-0">
                <p className="font-bold text-slate-800">
                  <span className="font-mono text-teal-700" dir="ltr">
                    #{r.docNo}
                  </span>{' '}
                  {r.employee}
                </p>
                <p className="text-sm text-slate-500">
                  {r.factory && `${r.factory} · `}
                  {r.department} · {formatDateTime(r.requestedAt)}
                </p>
                <p className="text-xs text-slate-400">
                  {r.lines.length} {t.requests.linesSuffix} · {r.qty} {t.stock.piecesSuffix}
                  {r.cost > 0 && ` · ${r.cost.toFixed(2)}`}
                </p>
              </div>
              <Badge tone={TONE[r.status] ?? 'slate'}>{t.requests.status[r.status]}</Badge>
            </button>

            {open === r.id && (
              <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                {r.lines.map((l) => (
                  <div key={l.line_id} className="flex justify-between gap-2 text-sm">
                    <span className="text-slate-700">
                      {l.item_name}
                      {l.type_name ? ` — ${l.type_name}` : ''}
                      {l.size_label && l.size_label !== 'One size' ? ` — ${l.size_label}` : ''}
                    </span>
                    <span className="shrink-0 font-bold text-slate-800">
                      {l.qty}
                      {Number(l.line_cost ?? 0) > 0 && (
                        <span className="ms-2 font-normal text-slate-500">
                          {Number(l.line_cost).toFixed(2)}
                        </span>
                      )}
                    </span>
                  </div>
                ))}
                {r.note && <p className="text-xs text-slate-500">{r.note}</p>}
                {r.rejectReason && (
                  <p className="text-xs font-semibold text-red-600">{r.rejectReason}</p>
                )}

                <div className="flex flex-wrap justify-end gap-2 pt-1">
                  {r.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        className={btnPrimary}
                        onClick={() => void act(r.id, 'fn_approve_ppe_request')}
                      >
                        {t.requests.approve}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        className="rounded-xl px-4 py-2.5 text-sm font-bold text-red-600 ring-1 ring-red-200"
                        onClick={() => {
                          const why = window.prompt(t.requests.rejectReason) ?? ''
                          void act(r.id, 'fn_close_ppe_request', { p_reason: why })
                        }}
                      >
                        {t.requests.reject}
                      </button>
                    </>
                  )}
                  {r.status === 'approved' && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        className={btnPrimary}
                        onClick={() => void act(r.id, 'fn_complete_ppe_request')}
                      >
                        {t.requests.markDone}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        className="rounded-xl px-4 py-2.5 text-sm font-bold text-red-600 ring-1 ring-red-200"
                        onClick={() => {
                          const why = window.prompt(t.requests.cancelReason) ?? ''
                          void act(r.id, 'fn_close_ppe_request', { p_reason: why })
                        }}
                      >
                        {t.requests.cancel}
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </Card>
        ))}
      </div>

      {showNew && <NewRequestModal onClose={() => setShowNew(false)} />}
    </div>
  )
}
