import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { PpeIssueLogRow } from '../../lib/domain'
import { todayRiyadh, riyadhDayRangeUtc, formatDateOnly } from '../../lib/format'
import { Card, Spinner, ErrorBox, EmptyState, btnPrimary, inputCls } from '../../components/ui'
import { Logo } from '../../components/Logo'
import { t, dbErrorMessage } from '../../i18n/ar'

const ALL = '__all__'

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

async function fetchIssueLog(from: string, to: string) {
  const start = riyadhDayRangeUtc(from).start
  const end = riyadhDayRangeUtc(to).end
  const { data, error } = await supabase
    .from('v_ppe_issue_log')
    .select('*')
    .gte('issued_at', start)
    .lt('issued_at', end)
    .order('issued_at', { ascending: true })
  if (error) throw error
  return (data ?? []) as PpeIssueLogRow[]
}

interface Total {
  qty: number
  cost: number
  lines: number
}

function totalsBy(rows: PpeIssueLogRow[], key: (r: PpeIssueLogRow) => string) {
  const map = new Map<string, Total>()
  for (const r of rows) {
    const k = key(r) || '—'
    const e = map.get(k) ?? { qty: 0, cost: 0, lines: 0 }
    e.qty += r.qty ?? 0
    e.cost += Number(r.line_cost ?? 0)
    e.lines += 1
    map.set(k, e)
  }
  return [...map.entries()].sort((a, b) => b[1].cost - a[1].cost || b[1].qty - a[1].qty)
}

export function StoreReportPage() {
  const today = todayRiyadh()
  const [from, setFrom] = useState(today.slice(0, 8) + '01')
  const [to, setTo] = useState(today)
  const [factory, setFactory] = useState(ALL)
  const [category, setCategory] = useState(ALL)

  const start = from <= to ? from : to
  const end = from <= to ? to : from

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['store-report', start, end],
    queryFn: () => fetchIssueLog(start, end),
  })

  const factories = useMemo(
    () => [...new Set((data ?? []).map((r) => r.factory || '—'))].sort(),
    [data],
  )
  const categories = useMemo(
    () => [...new Set((data ?? []).map((r) => r.category || '—'))].sort(),
    [data],
  )

  const rows = useMemo(
    () =>
      (data ?? []).filter(
        (r) =>
          (factory === ALL || (r.factory || '—') === factory) &&
          (category === ALL || (r.category || '—') === category),
      ),
    [data, factory, category],
  )

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  const byPerson = totalsBy(rows, (r) => r.employee_name ?? '')
  const byItem = totalsBy(rows, (r) => [r.item_name, r.type_name].filter(Boolean).join(' — '))
  const byFactory = totalsBy(rows, (r) => r.factory ?? '')
  const byDept = totalsBy(rows, (r) => r.department ?? '')
  const totalQty = rows.reduce((s, r) => s + (r.qty ?? 0), 0)
  const totalCost = rows.reduce((s, r) => s + Number(r.line_cost ?? 0), 0)
  const people = new Set(rows.map((r) => r.employee_id)).size
  const priced = rows.some((r) => Number(r.unit_price ?? 0) > 0)

  function setRange(kind: 'today' | 'month' | 'ytd') {
    if (kind === 'today') setFrom(today)
    else if (kind === 'month') setFrom(today.slice(0, 8) + '01')
    else setFrom(today.slice(0, 4) + '-01-01')
    setTo(today)
  }

  return (
    <div className="space-y-4">
      <div className="no-print space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            {t.storeReport.title}
          </h1>
          <button type="button" className={btnPrimary} onClick={() => window.print()}>
            {t.dailyReport.print}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['today', 'month', 'ytd'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setRange(k)}
              className="rounded-xl bg-surface px-3 py-1.5 text-sm font-bold text-body ring-1 ring-edge hover:text-accent"
            >
              {t.storeReport.range[k]}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-body">
              {t.dailyReport.from}
            </span>
            <input type="date" dir="ltr" className={inputCls} value={from} max={today}
              onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-body">
              {t.dailyReport.to}
            </span>
            <input type="date" dir="ltr" className={inputCls} value={to} max={today}
              onChange={(e) => setTo(e.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-body">
              {t.dailyReport.factory}
            </span>
            <select className={inputCls} value={factory} onChange={(e) => setFactory(e.target.value)}>
              <option value={ALL}>{t.dailyReport.allFactories}</option>
              {factories.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-body">
              {t.ppeItems.category}
            </span>
            <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value={ALL}>{t.common.all}</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="hidden items-center justify-between border-b-2 border-slate-800 pb-3 print:flex">
        <Logo className="text-2xl" />
        <div className="text-left">
          <p className="font-bold text-ink">{t.storeReport.title}</p>
          <p className="text-sm text-body" dir="ltr">
            {start === end ? formatDateOnly(start) : `${formatDateOnly(start)} — ${formatDateOnly(end)}`}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card>
          <p className="text-3xl font-extrabold text-accent">{totalQty}</p>
          <p className="mt-1 text-sm font-semibold text-body">{t.storeReport.totalIssued}</p>
        </Card>
        <Card>
          <p className="text-3xl font-extrabold text-ink" dir="ltr">{money(totalCost)}</p>
          <p className="mt-1 text-sm font-semibold text-body">{t.storeReport.totalCost}</p>
        </Card>
        <Card>
          <p className="text-3xl font-extrabold text-ink">{people}</p>
          <p className="mt-1 text-sm font-semibold text-body">{t.storeReport.people}</p>
        </Card>
        <Card>
          <p className="text-3xl font-extrabold text-ink">{rows.length}</p>
          <p className="mt-1 text-sm font-semibold text-body">{t.storeReport.lines}</p>
        </Card>
      </div>

      {!priced && rows.length > 0 && (
        <p className="rounded-xl bg-warn/10 p-3 text-sm font-semibold text-warn">
          {t.storeReport.noPrices}
        </p>
      )}

      {rows.length === 0 ? (
        <EmptyState message={t.storeReport.empty} />
      ) : (
        <>
          <TotalsTable
            title={t.storeReport.byPerson}
            nameHeader={t.issue.employee}
            rows={byPerson}
            totalQty={totalQty}
            totalCost={totalCost}
          />
          <TotalsTable
            title={t.storeReport.byItem}
            nameHeader={t.stock.item}
            rows={byItem}
            totalQty={totalQty}
            totalCost={totalCost}
          />

          <TypeComparison rows={rows} />

          <div className="grid gap-4 md:grid-cols-2">
            <GroupCard title={t.storeReport.byFactory} rows={byFactory} total={totalCost || totalQty} useCost={totalCost > 0} />
            <GroupCard title={t.storeReport.byDepartment} rows={byDept} total={totalCost || totalQty} useCost={totalCost > 0} />
          </div>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-body">{t.storeReport.log}</h2>
            <Card className="overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-edge bg-sunken text-body">
                    <th className="px-3 py-2.5 text-start font-bold">{t.common.date}</th>
                    <th className="px-3 py-2.5 text-start font-bold">{t.issue.employee}</th>
                    <th className="px-3 py-2.5 text-start font-bold">{t.dailyReport.colFactory}</th>
                    <th className="px-3 py-2.5 text-start font-bold">{t.stock.item}</th>
                    <th className="px-3 py-2.5 text-center font-bold">{t.common.quantity}</th>
                    <th className="px-3 py-2.5 text-center font-bold">{t.storeReport.cost}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.line_id} className="border-b border-hair last:border-0">
                      <td className="whitespace-nowrap px-3 py-2 text-body" dir="ltr">
                        {r.issued_at ? formatDateOnly(r.issued_at.slice(0, 10)) : '—'}
                      </td>
                      <td className="px-3 py-2 font-semibold text-ink">{r.employee_name}</td>
                      <td className="px-3 py-2 text-body">{r.factory || '—'}</td>
                      <td className="px-3 py-2 text-body">
                        {r.item_name}
                        {r.type_name && <span className="text-mute"> — {r.type_name}</span>}
                        {r.size_label && r.size_label !== 'One size' && (
                          <span className="ms-1 text-xs text-faint">({r.size_label})</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-center font-bold text-ink">{r.qty}</td>
                      <td className="px-3 py-2 text-center text-body" dir="ltr">
                        {Number(r.line_cost ?? 0) > 0 ? money(Number(r.line_cost)) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </section>
        </>
      )}
    </div>
  )
}

function TotalsTable({
  title,
  nameHeader,
  rows,
  totalQty,
  totalCost,
}: {
  title: string
  nameHeader: string
  rows: [string, Total][]
  totalQty: number
  totalCost: number
}) {
  const [limit, setLimit] = useState(15)
  const shown = rows.slice(0, limit)
  return (
    <section className="space-y-2">
      <h2 className="text-base font-bold text-body">{title}</h2>
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-edge bg-sunken text-body">
              <th className="px-3 py-2.5 text-start font-bold">{nameHeader}</th>
              <th className="px-3 py-2.5 text-center font-bold">{t.common.quantity}</th>
              <th className="px-3 py-2.5 text-center font-bold">{t.storeReport.cost}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(([name, v]) => (
              <tr key={name} className="border-b border-hair">
                <td className="px-3 py-2 font-semibold text-ink">{name}</td>
                <td className="px-3 py-2 text-center text-body">{v.qty}</td>
                <td className="px-3 py-2 text-center font-bold text-ink" dir="ltr">
                  {v.cost > 0 ? money(v.cost) : '—'}
                </td>
              </tr>
            ))}
            <tr className="bg-sunken font-extrabold text-ink">
              <td className="px-3 py-2.5">{t.storeReport.total}</td>
              <td className="px-3 py-2.5 text-center">{totalQty}</td>
              <td className="px-3 py-2.5 text-center" dir="ltr">
                {totalCost > 0 ? money(totalCost) : '—'}
              </td>
            </tr>
          </tbody>
        </table>
      </Card>
      {rows.length > shown.length && (
        <button
          type="button"
          className="no-print w-full rounded-xl bg-surface py-2.5 text-sm font-bold text-accent ring-1 ring-edge"
          onClick={() => setLimit((n) => n + 25)}
        >
          {t.employees.showMore} ({rows.length - shown.length})
        </button>
      )}
    </section>
  )
}

/**
 * Same item, different makes. For each item bought in more than one type, what
 * each type cost — and what the whole quantity would have cost had it all been
 * one type. That is the "should I buy this one instead" number.
 */
function TypeComparison({ rows }: { rows: PpeIssueLogRow[] }) {
  const families = useMemo(() => {
    const byItem = new Map<string, Map<string, { qty: number; cost: number; price: number }>>()
    for (const r of rows) {
      if (!r.item_name) continue
      const types = byItem.get(r.item_name) ?? new Map()
      const key = r.type_name || '—'
      const e = types.get(key) ?? { qty: 0, cost: 0, price: 0 }
      e.qty += r.qty ?? 0
      e.cost += Number(r.line_cost ?? 0)
      e.price = Number(r.unit_price ?? 0) || e.price
      types.set(key, e)
      byItem.set(r.item_name, types)
    }
    return [...byItem.entries()]
      .filter(([, types]) => types.size > 1 && [...types.values()].some((v) => v.price > 0))
      .map(([item, types]) => {
        const list = [...types.entries()].map(([type, v]) => ({ type, ...v }))
        const qty = list.reduce((s, x) => s + x.qty, 0)
        const cost = list.reduce((s, x) => s + x.cost, 0)
        return { item, qty, cost, list: list.sort((a, b) => a.price - b.price) }
      })
      .sort((a, b) => b.cost - a.cost)
  }, [rows])

  if (families.length === 0) return null

  return (
    <section className="space-y-2">
      <h2 className="text-base font-bold text-body">{t.storeReport.comparison}</h2>
      <p className="text-xs text-mute">{t.storeReport.comparisonHint}</p>
      {families.map((f) => (
        <Card key={f.item} className="overflow-x-auto">
          <p className="mb-2 font-bold text-ink">
            {f.item}{' '}
            <span className="font-normal text-mute">
              — {f.qty} {t.stock.piecesSuffix}, {money(f.cost)}
            </span>
          </p>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-edge text-body">
                <th className="px-2 py-2 text-start font-bold">{t.requests.type}</th>
                <th className="px-2 py-2 text-center font-bold">{t.requests.price}</th>
                <th className="px-2 py-2 text-center font-bold">{t.common.quantity}</th>
                <th className="px-2 py-2 text-center font-bold">{t.storeReport.cost}</th>
                <th className="px-2 py-2 text-center font-bold">{t.storeReport.ifAll}</th>
                <th className="px-2 py-2 text-center font-bold">{t.storeReport.difference}</th>
              </tr>
            </thead>
            <tbody>
              {f.list.map((x) => {
                const ifAll = f.qty * x.price
                const diff = ifAll - f.cost
                return (
                  <tr key={x.type} className="border-b border-hair last:border-0">
                    <td className="px-2 py-2 font-semibold text-ink">{x.type}</td>
                    <td className="px-2 py-2 text-center text-body" dir="ltr">
                      {x.price > 0 ? money(x.price) : '—'}
                    </td>
                    <td className="px-2 py-2 text-center text-body">{x.qty}</td>
                    <td className="px-2 py-2 text-center text-body" dir="ltr">
                      {money(x.cost)}
                    </td>
                    <td className="px-2 py-2 text-center font-bold text-ink" dir="ltr">
                      {x.price > 0 ? money(ifAll) : '—'}
                    </td>
                    <td
                      className={`px-2 py-2 text-center font-extrabold ${
                        diff < 0 ? 'text-good' : diff > 0 ? 'text-danger' : 'text-faint'
                      }`}
                      dir="ltr"
                    >
                      {x.price > 0 ? `${diff > 0 ? '+' : ''}${money(diff)}` : '—'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </Card>
      ))}
    </section>
  )
}

function GroupCard({
  title,
  rows,
  total,
  useCost,
}: {
  title: string
  rows: [string, Total][]
  total: number
  useCost: boolean
}) {
  return (
    <Card>
      <p className="mb-3 text-sm font-bold text-body">{title}</p>
      <div className="space-y-2">
        {rows.slice(0, 12).map(([name, v]) => {
          const value = useCost ? v.cost : v.qty
          const pct = total ? Math.round((value / total) * 100) : 0
          return (
            <div key={name}>
              <div className="mb-1 flex justify-between gap-2 text-sm">
                <span className="truncate font-semibold text-body">{name}</span>
                <span className="shrink-0 text-mute" dir="ltr">
                  {useCost ? money(v.cost) : v.qty}
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-raised">
                <div className="h-full rounded-full bg-teal-600" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )
        })}
      </div>
    </Card>
  )
}
