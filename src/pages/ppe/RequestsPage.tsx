import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import type { Employee, PpeRequestLineRow, StockLevel } from '../../lib/domain'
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
type TargetKind = 'employee' | 'department' | 'factory'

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
  targetKind: TargetKind
  employeeId: string | null
  target: string
  department: string
  factory: string
  productionOrder: string
  requestedAt: string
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
        targetKind: (r.target_kind as TargetKind) ?? 'employee',
        employeeId: r.employee_id,
        target: r.target_name ?? '—',
        department: r.department ?? '',
        factory: r.factory ?? '',
        productionOrder: r.production_order ?? '',
        requestedAt: r.requested_at ?? '',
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

interface Draft {
  key: number
  itemId: string
  type: string
  variantId: string
  qty: string
  operationNo: string
}

function RequestModal({ existing, onClose }: { existing?: Grouped; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { data, isPending, error } = useQuery({ queryKey: ['request-pick'], queryFn: fetchPickData })

  const [targetKind, setTargetKind] = useState<TargetKind>(existing?.targetKind ?? 'employee')
  const [employeeId, setEmployeeId] = useState(existing?.employeeId ?? '')
  const [empSearch, setEmpSearch] = useState('')
  const [department, setDepartment] = useState(existing?.department ?? '')
  const [factory, setFactory] = useState(existing?.factory ?? '')
  const [productionOrder, setProductionOrder] = useState(existing?.productionOrder ?? '')
  const [note, setNote] = useState(existing?.note ?? '')
  const [category, setCategory] = useState(ALL)
  const [lines, setLines] = useState<Draft[]>(
    existing
      ? existing.lines.map((l, i) => ({
          key: i + 1,
          itemId: l.item_id ?? '',
          type: l.type_name ?? '',
          variantId: l.variant_id ?? '',
          qty: String(l.qty ?? 1),
          operationNo: l.operation_no ?? '',
        }))
      : [],
  )
  const [nextKey, setNextKey] = useState((existing?.lines.length ?? 0) + 1)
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

  const departments = useMemo(
    () => [...new Set((data?.employees ?? []).map((e) => e.department).filter(Boolean))].sort(),
    [data],
  )
  const factories = useMemo(
    () => [...new Set((data?.employees ?? []).map((e) => e.factory).filter(Boolean))].sort(),
    [data],
  )

  // the catalogue filtered to one category, so a uniform-only request stays a
  // short list rather than the whole store
  const levels = useMemo(
    () => (data?.levels ?? []).filter((l) => category === ALL || (l.category ?? '') === category),
    [data, category],
  )
  const categories = useMemo(
    () => [...new Set((data?.levels ?? []).map((l) => l.category ?? ''))].filter(Boolean).sort(),
    [data],
  )

  const items = useMemo(() => {
    const seen = new Map<string, string>()
    for (const l of levels) {
      if (l.item_id && l.item_name && !seen.has(l.item_id)) seen.set(l.item_id, l.item_name)
    }
    return [...seen.entries()].map(([id, name]) => ({ id, name }))
  }, [levels])

  const title = existing ? `${t.requests.editTitle} #${existing.docNo}` : t.requests.newTitle
  if (isPending)
    return (
      <Modal title={title} onClose={onClose}>
        <Spinner />
      </Modal>
    )
  if (error)
    return (
      <Modal title={title} onClose={onClose}>
        <ErrorBox message={dbErrorMessage(error)} />
      </Modal>
    )

  const employee = data.employees.find((e) => e.id === employeeId)
  const levelBy = new Map(data.levels.map((l) => [l.variant_id, l]))

  const typesOf = (itemId: string) =>
    [...new Set(levels.filter((l) => l.item_id === itemId).map((l) => l.type_name ?? ''))]
  const sizesOf = (itemId: string, type: string) =>
    levels.filter((l) => l.item_id === itemId && (l.type_name ?? '') === type)

  function setLine(key: number, patch: Partial<Draft>) {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  }

  /** Collapse a level that offers exactly one choice, so PPE stays two clicks. */
  function pickItem(key: number, itemId: string) {
    const types = typesOf(itemId)
    const type = types.length === 1 ? types[0] : ''
    const sizes = types.length === 1 ? sizesOf(itemId, type) : []
    setLine(key, { itemId, type, variantId: sizes.length === 1 ? (sizes[0].variant_id ?? '') : '' })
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
  const targetOk =
    targetKind === 'employee'
      ? !!employeeId
      : targetKind === 'department'
        ? !!department.trim()
        : !!factory.trim()
  const canSubmit = targetOk && valid.length > 0 && valid.length === lines.length

  async function onSubmit() {
    if (!canSubmit) return
    setSubmitError(null)
    setBusy(true)

    const payload = valid.map((l) => ({
      ppe_variant_id: l.variantId,
      qty: Number(l.qty),
      operation_no: l.operationNo.trim(),
    }))

    if (!existing) {
      const { error: rpcErr } = await supabase.rpc('fn_raise_ppe_request', {
        p_lines: payload as unknown as Json,
        p_target_kind: targetKind,
        p_employee_id: targetKind === 'employee' ? employeeId : undefined,
        p_department: department.trim() || undefined,
        p_factory: factory.trim() || undefined,
        p_production_order: productionOrder.trim() || undefined,
        p_note: note.trim() || undefined,
      })
      setBusy(false)
      if (rpcErr) {
        setSubmitError(dbErrorMessage(rpcErr))
        return
      }
    } else {
      // Head first, then the lines: the new set goes in before the old one is
      // cleared, so a failure halfway leaves the request as it was, not empty.
      const { error: headErr } = await supabase
        .from('ppe_requests')
        .update({
          target_kind: targetKind,
          employee_id: targetKind === 'employee' ? employeeId : null,
          department: department.trim(),
          factory: factory.trim(),
          production_order: productionOrder.trim(),
          note: note.trim() || null,
        })
        .eq('id', existing.id)
      if (headErr) {
        setBusy(false)
        setSubmitError(dbErrorMessage(headErr))
        return
      }

      const oldIds = existing.lines.map((l) => l.line_id!).filter(Boolean)
      const { error: insErr } = await supabase
        .from('ppe_request_lines')
        .insert(payload.map((l) => ({ ...l, request_id: existing.id })))
      if (insErr) {
        setBusy(false)
        setSubmitError(dbErrorMessage(insErr))
        return
      }
      if (oldIds.length > 0) {
        const { error: delErr } = await supabase.from('ppe_request_lines').delete().in('id', oldIds)
        if (delErr) {
          setBusy(false)
          setSubmitError(dbErrorMessage(delErr))
          return
        }
      }
      setBusy(false)
    }

    await queryClient.invalidateQueries({ queryKey: ['ppe-requests'] })
    await queryClient.invalidateQueries({ queryKey: ['ppe-stock'] })
    onClose()
  }

  return (
    <Modal title={title} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex gap-1.5">
          {(['employee', 'department', 'factory'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTargetKind(k)}
              className={`flex-1 rounded-xl px-3 py-2 text-sm font-bold transition ${
                targetKind === k
                  ? 'bg-teal-700 text-white'
                  : 'bg-surface text-body ring-1 ring-edge'
              }`}
            >
              {t.requests.target[k]}
            </button>
          ))}
        </div>

        {targetKind === 'employee' &&
          (employee ? (
            <div className="flex items-start justify-between gap-3 rounded-xl bg-sunken p-3">
              <div className="min-w-0">
                <p className="font-bold text-ink">{employee.name}</p>
                <p className="text-sm text-mute">
                  {employee.factory && `${employee.factory} · `}
                  {employee.department}
                </p>
              </div>
              <button
                type="button"
                className="shrink-0 text-sm font-bold text-accent"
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
                <ul className="mt-2 max-h-56 divide-y divide-hair overflow-y-auto rounded-xl ring-1 ring-edge">
                  {matches.map((emp) => (
                    <li key={emp.id}>
                      <button
                        type="button"
                        className="w-full px-3 py-2 text-start hover:bg-sunken"
                        onClick={() => {
                          setEmployeeId(emp.id)
                          setDepartment(emp.department)
                          setFactory(emp.factory)
                        }}
                      >
                        <span className="block font-semibold text-ink">{emp.name}</span>
                        <span className="block text-xs text-mute">
                          {emp.factory && `${emp.factory} · `}
                          {emp.department}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Field>
          ))}

        <div className="grid grid-cols-2 gap-3">
          <Field label={t.requests.department}>
            <input
              className={inputCls}
              list="dept-options"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            />
            <datalist id="dept-options">
              {departments.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </Field>
          <Field label={t.dailyReport.factory}>
            <input
              className={inputCls}
              list="factory-options"
              value={factory}
              onChange={(e) => setFactory(e.target.value)}
            />
            <datalist id="factory-options">
              {factories.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </Field>
        </div>

        <Field label={t.requests.productionOrder} hint={t.common.optional}>
          <input
            dir="ltr"
            className={inputCls}
            value={productionOrder}
            onChange={(e) => setProductionOrder(e.target.value)}
          />
        </Field>

        <div className="flex flex-wrap gap-1.5">
          {[ALL, ...categories].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                category === c
                  ? 'bg-slate-800 text-white'
                  : 'bg-surface text-body ring-1 ring-edge'
              }`}
            >
              {c === ALL ? t.common.all : c}
            </button>
          ))}
        </div>

        <div className="space-y-2">
          {lines.map((line) => {
            const types = line.itemId ? typesOf(line.itemId) : []
            const sizes = line.itemId ? sizesOf(line.itemId, line.type) : []
            const lvl = line.variantId ? levelBy.get(line.variantId) : undefined
            const short = !!lvl && Number(line.qty) > (lvl.available_qty ?? 0)
            return (
              <div key={line.key} className="rounded-xl bg-sunken p-3">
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
                  <Field label={t.requests.operationNo} hint={t.common.optional}>
                    <input
                      dir="ltr"
                      className={inputCls}
                      value={line.operationNo}
                      onChange={(e) => setLine(line.key, { operationNo: e.target.value })}
                    />
                  </Field>
                </div>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className={short ? 'font-bold text-warn' : 'text-mute'}>
                    {lvl
                      ? `${t.requests.available}: ${lvl.available_qty} · ${t.requests.price}: ${Number(lvl.unit_price ?? 0).toFixed(2)}`
                      : ''}
                  </span>
                  <button
                    type="button"
                    className="font-bold text-danger"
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
            setLines((prev) => [
              ...prev,
              { key: nextKey, itemId: '', type: '', variantId: '', qty: '1', operationNo: '' },
            ])
            setNextKey((k) => k + 1)
          }}
        >
          + {t.issue.addLine}
        </button>

        <Field label={t.common.note}>
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>

        {total > 0 && (
          <p className="rounded-xl bg-accent/10 p-3 text-sm font-bold text-accent">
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
          {busy ? t.common.saving : existing ? t.common.save : t.requests.submit}
        </button>
      </div>
    </Modal>
  )
}

export function RequestsPage() {
  const queryClient = useQueryClient()
  const { can } = useAuth()
  const canRequest = can('store.request')
  const canApprove = can('store.approve')
  const [modal, setModal] = useState<{ existing?: Grouped } | null>(null)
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

  async function refresh() {
    await refetch()
    await queryClient.invalidateQueries({ queryKey: ['ppe-stock'] })
    await queryClient.invalidateQueries({ queryKey: ['store-report'] })
    await queryClient.invalidateQueries({ queryKey: ['dashboard-counts'] })
  }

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
    await refresh()
  }

  async function remove(r: Grouped) {
    if (!window.confirm(t.requests.deleteConfirm)) return
    setActionError(null)
    setBusyId(r.id)
    const { error: err } = await supabase.from('ppe_requests').delete().eq('id', r.id)
    setBusyId(null)
    if (err) {
      setActionError(dbErrorMessage(err))
      return
    }
    await refresh()
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t.requests.title}
        subtitle={t.requests.subtitle}
        action={
          canRequest && (
            <button type="button" className={btnPrimary} onClick={() => setModal({})}>
              {t.requests.newTitle}
            </button>
          )
        }
      />

      <div className="flex flex-wrap gap-1.5">
        {[ALL, 'pending', 'approved', 'done', 'rejected', 'cancelled'].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatus(s)}
            className={`rounded-xl px-3 py-1.5 text-sm font-bold transition ${
              status === s ? 'bg-teal-700 text-white' : 'bg-surface text-body ring-1 ring-edge'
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
                <p className="font-bold text-ink">
                  <span className="font-mono text-accent" dir="ltr">
                    #{r.docNo}
                  </span>{' '}
                  {r.target}
                  {r.targetKind !== 'employee' && (
                    <span className="ms-2 align-middle">
                      <Badge tone="slate">{t.requests.target[r.targetKind]}</Badge>
                    </span>
                  )}
                </p>
                <p className="text-sm text-mute">
                  {r.factory && `${r.factory} · `}
                  {r.department} · {formatDateTime(r.requestedAt)}
                </p>
                <p className="text-xs text-faint">
                  {r.lines.length} {t.requests.linesSuffix} · {r.qty} {t.stock.piecesSuffix}
                  {r.cost > 0 && ` · ${r.cost.toFixed(2)}`}
                  {r.productionOrder && ` · ${t.requests.productionOrder} ${r.productionOrder}`}
                </p>
              </div>
              <Badge tone={TONE[r.status] ?? 'slate'}>{t.requests.status[r.status]}</Badge>
            </button>

            {open === r.id && (
              <div className="mt-3 space-y-2 border-t border-hair pt-3">
                {r.lines.map((l) => (
                  <div key={l.line_id} className="flex justify-between gap-2 text-sm">
                    <span className="text-body">
                      {l.item_name}
                      {l.type_name ? ` — ${l.type_name}` : ''}
                      {l.size_label && l.size_label !== 'One size' ? ` — ${l.size_label}` : ''}
                      {l.operation_no && (
                        <span className="ms-2 font-mono text-xs text-faint" dir="ltr">
                          {l.operation_no}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 font-bold text-ink">
                      {l.qty}
                      {Number(l.line_cost ?? 0) > 0 && (
                        <span className="ms-2 font-normal text-mute">
                          {Number(l.line_cost).toFixed(2)}
                        </span>
                      )}
                    </span>
                  </div>
                ))}
                {r.note && <p className="text-xs text-mute">{r.note}</p>}
                {r.rejectReason && (
                  <p className="text-xs font-semibold text-danger">{r.rejectReason}</p>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <Link
                    to={`/store/requests/${r.id}/form`}
                    className="rounded-xl px-4 py-2.5 text-sm font-bold text-body ring-1 ring-edge"
                  >
                    {t.requests.printForm}
                  </Link>
                  {r.status === 'pending' && canRequest && (
                    <button
                      type="button"
                      className="rounded-xl px-4 py-2.5 text-sm font-bold text-accent ring-1 ring-accent/30"
                      onClick={() => setModal({ existing: r })}
                    >
                      {t.common.edit}
                    </button>
                  )}
                  {r.status === 'pending' && canApprove && (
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
                        className="rounded-xl px-4 py-2.5 text-sm font-bold text-danger ring-1 ring-danger/30"
                        onClick={() => {
                          const why = window.prompt(t.requests.rejectReason) ?? ''
                          void act(r.id, 'fn_close_ppe_request', { p_reason: why })
                        }}
                      >
                        {t.requests.reject}
                      </button>
                    </>
                  )}
                  {r.status === 'approved' && canApprove && (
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
                        className="rounded-xl px-4 py-2.5 text-sm font-bold text-danger ring-1 ring-danger/30"
                        onClick={() => {
                          const why = window.prompt(t.requests.cancelReason) ?? ''
                          void act(r.id, 'fn_close_ppe_request', { p_reason: why })
                        }}
                      >
                        {t.requests.cancel}
                      </button>
                    </>
                  )}
                  {r.status !== 'done' && canRequest && (
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      className="rounded-xl px-4 py-2.5 text-sm font-bold text-danger"
                      onClick={() => void remove(r)}
                    >
                      {t.common.delete}
                    </button>
                  )}
                </div>
              </div>
            )}
          </Card>
        ))}
      </div>

      {modal && <RequestModal existing={modal.existing} onClose={() => setModal(null)} />}
    </div>
  )
}
