import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { PpeIssueLogRow } from '../../lib/domain'
import { todayRiyadh, riyadhDayRangeUtc, formatDateOnly } from '../../lib/format'
import { Card, Spinner, ErrorBox, EmptyState, btnPrimary, inputCls } from '../../components/ui'
import { Logo } from '../../components/Logo'
import { t, dbErrorMessage } from '../../i18n/ar'

const ALL = '__all__'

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

/** Totals for one grouping key, in the order the keys first appear. */
function totalsBy(rows: PpeIssueLogRow[], key: (r: PpeIssueLogRow) => string) {
  const map = new Map<string, { qty: number; lines: number }>()
  for (const r of rows) {
    const k = key(r) || '—'
    const e = map.get(k) ?? { qty: 0, lines: 0 }
    e.qty += r.qty ?? 0
    e.lines += 1
    map.set(k, e)
  }
  return [...map.entries()].sort((a, b) => b[1].qty - a[1].qty)
}

export function StoreReportPage() {
  const monthStart = todayRiyadh().slice(0, 8) + '01'
  const [from, setFrom] = useState(monthStart)
  const [to, setTo] = useState(todayRiyadh())
  const [factory, setFactory] = useState(ALL)
  const [category, setCategory] = useState(ALL)

  const start = from <= to ? from : to
  const end = from <= to ? to : from

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['store-report', start, end],
    queryFn: () => fetchIssueLog(start, end),
  })

  // filter lists come from the period's own rows, so they never offer an
  // option that would empty the report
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

  const byItem = totalsBy(rows, (r) => `${r.item_name ?? ''}|${r.size_label ?? ''}`)
  const byFactory = totalsBy(rows, (r) => r.factory ?? '')
  const byDept = totalsBy(rows, (r) => r.department ?? '')
  const totalQty = rows.reduce((s, r) => s + (r.qty ?? 0), 0)
  const people = new Set(rows.map((r) => r.employee_id)).size

  return (
    <div className="space-y-4">
      <div className="no-print space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            {t.storeReport.title}
          </h1>
          <button type="button" className={btnPrimary} onClick={() => window.print()}>
            {t.dailyReport.print}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">
              {t.dailyReport.from}
            </span>
            <input
              type="date"
              dir="ltr"
              className={inputCls}
              value={from}
              max={todayRiyadh()}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">
              {t.dailyReport.to}
            </span>
            <input
              type="date"
              dir="ltr"
              className={inputCls}
              value={to}
              max={todayRiyadh()}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">
              {t.dailyReport.factory}
            </span>
            <select className={inputCls} value={factory} onChange={(e) => setFactory(e.target.value)}>
              <option value={ALL}>{t.dailyReport.allFactories}</option>
              {factories.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">
              {t.ppeItems.category}
            </span>
            <select
              className={inputCls}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value={ALL}>{t.common.all}</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="hidden items-center justify-between border-b-2 border-slate-800 pb-3 print:flex">
        <Logo className="text-2xl" />
        <div className="text-left">
          <p className="font-bold text-slate-800">{t.storeReport.title}</p>
          <p className="text-sm text-slate-600" dir="ltr">
            {start === end ? formatDateOnly(start) : `${formatDateOnly(start)} — ${formatDateOnly(end)}`}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Card>
          <p className="text-3xl font-extrabold text-teal-700">{totalQty}</p>
          <p className="mt-1 text-sm font-semibold text-slate-600">{t.storeReport.totalIssued}</p>
        </Card>
        <Card>
          <p className="text-3xl font-extrabold text-slate-800">{rows.length}</p>
          <p className="mt-1 text-sm font-semibold text-slate-600">{t.storeReport.lines}</p>
        </Card>
        <Card>
          <p className="text-3xl font-extrabold text-slate-800">{people}</p>
          <p className="mt-1 text-sm font-semibold text-slate-600">{t.storeReport.people}</p>
        </Card>
      </div>

      {rows.length === 0 ? (
        <EmptyState message={t.storeReport.empty} />
      ) : (
        <>
          {/* the pivot the monthly sheets end with: how much of each item went out */}
          <section className="space-y-2">
            <h2 className="text-base font-bold text-slate-700">{t.storeReport.byItem}</h2>
            <Card className="overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-3 py-2.5 text-start font-bold">{t.stock.item}</th>
                    <th className="px-3 py-2.5 text-start font-bold">{t.stock.size}</th>
                    <th className="px-3 py-2.5 text-center font-bold">{t.common.quantity}</th>
                  </tr>
                </thead>
                <tbody>
                  {byItem.map(([key, v]) => {
                    const [item, size] = key.split('|')
                    return (
                      <tr key={key} className="border-b border-slate-100 last:border-0">
                        <td className="px-3 py-2 font-semibold text-slate-800">{item}</td>
                        <td className="px-3 py-2 text-slate-500">{size}</td>
                        <td className="px-3 py-2 text-center font-extrabold text-slate-800">
                          {v.qty}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </Card>
          </section>

          <div className="grid gap-4 md:grid-cols-2">
            <GroupCard title={t.storeReport.byFactory} rows={byFactory} total={totalQty} />
            <GroupCard title={t.storeReport.byDepartment} rows={byDept} total={totalQty} />
          </div>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-slate-700">{t.storeReport.log}</h2>
            <Card className="overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-3 py-2.5 text-start font-bold">{t.common.date}</th>
                    <th className="px-3 py-2.5 text-start font-bold">{t.issue.employee}</th>
                    <th className="px-3 py-2.5 text-start font-bold">{t.dailyReport.colFactory}</th>
                    <th className="px-3 py-2.5 text-start font-bold">{t.employees.department}</th>
                    <th className="px-3 py-2.5 text-start font-bold">{t.stock.item}</th>
                    <th className="px-3 py-2.5 text-center font-bold">{t.common.quantity}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.line_id} className="border-b border-slate-100 last:border-0">
                      <td className="whitespace-nowrap px-3 py-2 text-slate-600" dir="ltr">
                        {r.issued_at ? formatDateOnly(r.issued_at.slice(0, 10)) : '—'}
                      </td>
                      <td className="px-3 py-2 font-semibold text-slate-800">{r.employee_name}</td>
                      <td className="px-3 py-2 text-slate-600">{r.factory || '—'}</td>
                      <td className="px-3 py-2 text-slate-600">{r.department || '—'}</td>
                      <td className="px-3 py-2 text-slate-700">
                        {r.item_name}
                        {r.size_label && r.size_label !== 'One size' && (
                          <span className="ms-1 text-xs text-slate-400">({r.size_label})</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-center font-bold text-slate-800">{r.qty}</td>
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

function GroupCard({
  title,
  rows,
  total,
}: {
  title: string
  rows: [string, { qty: number; lines: number }][]
  total: number
}) {
  return (
    <Card>
      <p className="mb-3 text-sm font-bold text-slate-700">{title}</p>
      <div className="space-y-2">
        {rows.map(([name, v]) => {
          const pct = total ? Math.round((v.qty / total) * 100) : 0
          return (
            <div key={name}>
              <div className="mb-1 flex justify-between gap-2 text-sm">
                <span className="truncate font-semibold text-slate-700">{name}</span>
                <span className="shrink-0 text-slate-500">{v.qty}</span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-slate-200">
                <div className="h-full rounded-full bg-teal-600" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )
        })}
      </div>
    </Card>
  )
}
