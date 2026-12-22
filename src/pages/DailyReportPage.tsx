import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { todayRiyadh, riyadhDayRangeUtc, formatTime, formatDateOnly } from '../lib/format'
import { Card, Spinner, ErrorBox, EmptyState, Badge, btnPrimary, inputCls } from '../components/ui'
import { Logo } from '../components/Logo'
import { t, dbErrorMessage } from '../i18n/ar'

interface InspectionRow {
  id: string
  inspected_at: string
  overall_result: string
  inspector_name: string
  note: string | null
  equipment_id: string
  equipment: { name: string; tag_number: string; location: string; area: string } | null
  profiles: { name: string } | null
}

interface FailedAnswer {
  inspection_id: string
  item_text_snapshot: string
  value: string | null
  note: string | null
  inspections: { equipment: { name: string; tag_number: string } | null } | null
}

interface ReportData {
  inspections: InspectionRow[]
  failed: FailedAnswer[]
  totalActive: number
}

const ALL = '__all__'

/** Active units per factory — the coverage denominator, and the filter's options. */
async function fetchFactoryCounts() {
  const { data, error } = await supabase.from('equipment').select('location').eq('is_active', true)
  if (error) throw error
  const counts: Record<string, number> = {}
  for (const row of data ?? []) {
    if (row.location) counts[row.location] = (counts[row.location] ?? 0) + 1
  }
  return counts
}

async function fetchDailyReport(from: string, to: string) {
  const start = riyadhDayRangeUtc(from).start
  const end = riyadhDayRangeUtc(to).end

  const [insRes, failedRes, totalRes] = await Promise.all([
    supabase
      .from('inspections')
      .select(
        'id, inspected_at, overall_result, inspector_name, note, equipment_id, equipment(name, tag_number, location, area), profiles(name)',
      )
      .gte('inspected_at', start)
      .lt('inspected_at', end)
      .order('inspected_at', { ascending: true }),
    supabase
      .from('inspection_answers')
      .select(
        'inspection_id, item_text_snapshot, value, note, inspections!inner(inspected_at, equipment(name, tag_number))',
      )
      .eq('result', 'not_ok')
      .gte('inspections.inspected_at', start)
      .lt('inspections.inspected_at', end),
    supabase.from('equipment').select('id', { count: 'exact', head: true }).eq('is_active', true),
  ])

  const err = insRes.error ?? failedRes.error ?? totalRes.error
  if (err) throw err

  return {
    inspections: (insRes.data ?? []) as unknown as InspectionRow[],
    failed: (failedRes.data ?? []) as unknown as FailedAnswer[],
    totalActive: totalRes.count ?? 0,
  } satisfies ReportData
}

export function DailyReportPage() {
  const [from, setFrom] = useState(todayRiyadh())
  const [to, setTo] = useState(todayRiyadh())
  const [factory, setFactory] = useState(ALL)
  // guard against an inverted range
  const start = from <= to ? from : to
  const end = from <= to ? to : from

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['daily-report', start, end],
    queryFn: () => fetchDailyReport(start, end),
  })

  const factoriesQuery = useQuery({
    queryKey: ['report-factory-counts'],
    queryFn: fetchFactoryCounts,
  })

  // narrowing to one factory narrows the coverage denominator with it, so the
  // percentage keeps answering "of that factory's units"
  const view = useMemo<ReportData | undefined>(() => {
    if (!data) return undefined
    if (factory === ALL) return data
    const inspections = data.inspections.filter((i) => i.equipment?.location === factory)
    const keep = new Set(inspections.map((i) => i.id))
    return {
      inspections,
      failed: data.failed.filter((f) => keep.has(f.inspection_id)),
      totalActive: factoriesQuery.data?.[factory] ?? 0,
    }
  }, [data, factory, factoriesQuery.data])

  return (
    <div className="space-y-4">
      {/* controls — never printed */}
      <div className="no-print space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">{t.dailyReport.title}</h1>
          <button type="button" className={btnPrimary} onClick={() => window.print()}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
              <path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M6 14h12v7H6z" />
            </svg>
            {t.dailyReport.print}
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-body">{t.dailyReport.from}</span>
            <input type="date" dir="ltr" className={inputCls} value={from} max={todayRiyadh()} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-body">{t.dailyReport.to}</span>
            <input type="date" dir="ltr" className={inputCls} value={to} max={todayRiyadh()} onChange={(e) => setTo(e.target.value)} />
          </label>
          <label className="col-span-2 block md:col-span-1">
            <span className="mb-1.5 block text-xs font-semibold text-body">{t.dailyReport.factory}</span>
            <select className={inputCls} value={factory} onChange={(e) => setFactory(e.target.value)}>
              <option value={ALL}>{t.dailyReport.allFactories}</option>
              {Object.keys(factoriesQuery.data ?? {}).sort().map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {isPending ? (
        <Spinner />
      ) : error ? (
        <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />
      ) : (
        <ReportBody
          from={start}
          to={end}
          factory={factory === ALL ? null : factory}
          data={view ?? data}
        />
      )}
    </div>
  )
}

function ReportBody({
  from,
  to,
  factory,
  data,
}: {
  from: string
  to: string
  factory: string | null
  data: ReportData
}) {
  const single = from === to
  const { inspections, failed, totalActive } = data
  const total = inspections.length
  const passed = inspections.filter((i) => i.overall_result === 'pass').length
  const failedCount = total - passed
  const unitIds = new Set(inspections.map((i) => i.equipment_id))
  const coverage = totalActive ? Math.round((unitIds.size / totalActive) * 100) : 0

  // by factory
  const byFactory = new Map<string, { total: number; pass: number }>()
  for (const ins of inspections) {
    const loc = ins.equipment?.location ?? '—'
    const e = byFactory.get(loc) ?? { total: 0, pass: 0 }
    e.total += 1
    if (ins.overall_result === 'pass') e.pass += 1
    byFactory.set(loc, e)
  }
  const factoryRows = [...byFactory.entries()].sort((a, b) => b[1].total - a[1].total)
  const passPct = total ? Math.round((passed / total) * 100) : 0

  return (
    <div className="space-y-5">
      {/* print-only header */}
      <div className="hidden items-center justify-between border-b-2 border-slate-800 pb-3 print:flex">
        <Logo className="text-2xl" />
        <div className="text-left">
          <p className="font-bold text-ink">
            {single ? t.dailyReport.reportFor : t.dailyReport.rangeFor}
          </p>
          <p className="text-sm text-body" dir="ltr">
            {single ? formatDateOnly(from) : `${formatDateOnly(from)} — ${formatDateOnly(to)}`}
          </p>
          <p className="text-sm font-bold text-body">
            {t.dailyReport.factory}: {factory ?? t.dailyReport.allFactories}
          </p>
        </div>
      </div>

      {/* summary tiles */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card>
          <p className="text-3xl font-extrabold text-ink">{total}</p>
          <p className="mt-1 text-sm font-semibold text-body">{t.dailyReport.total}</p>
        </Card>
        <Card>
          <p className="text-3xl font-extrabold text-good">{passed}</p>
          <p className="mt-1 text-sm font-semibold text-body">{t.dailyReport.passed}</p>
        </Card>
        <Card>
          <p className="text-3xl font-extrabold text-danger">{failedCount}</p>
          <p className="mt-1 text-sm font-semibold text-body">{t.dailyReport.failed}</p>
        </Card>
        <Card>
          <p className="text-3xl font-extrabold text-accent">{coverage}%</p>
          <p className="mt-1 text-sm font-semibold text-body">
            {t.dailyReport.coverage} ({unitIds.size}/{totalActive})
          </p>
        </Card>
      </div>

      {total === 0 ? (
        <EmptyState message={t.dailyReport.empty} />
      ) : (
        <>
          {/* results + by factory charts */}
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <p className="mb-3 text-sm font-bold text-body">{t.dailyReport.resultsChart}</p>
              <div className="flex h-4 overflow-hidden rounded-full bg-raised">
                <div className="bg-emerald-500" style={{ width: `${passPct}%` }} />
                <div className="bg-red-500" style={{ width: `${100 - passPct}%` }} />
              </div>
              <div className="mt-2 flex justify-between text-sm">
                <span className="font-semibold text-good">
                  {t.dailyReport.passed}: {passed}
                </span>
                <span className="font-semibold text-danger">
                  {t.dailyReport.failed}: {failedCount}
                </span>
              </div>
            </Card>

            <Card className={factory ? 'hidden' : undefined}>
              <p className="mb-3 text-sm font-bold text-body">{t.dailyReport.byFactory}</p>
              <div className="space-y-2">
                {factoryRows.map(([loc, row]) => {
                  const pct = row.total ? Math.round((row.pass / row.total) * 100) : 0
                  return (
                    <div key={loc}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span className="font-semibold text-body">{loc}</span>
                        <span className="text-mute">
                          {row.pass}/{row.total}
                        </span>
                      </div>
                      <div className="h-2.5 overflow-hidden rounded-full bg-raised">
                        <div
                          className={`h-full rounded-full ${pct >= 90 ? 'bg-emerald-500' : pct >= 60 ? 'bg-amber-500' : 'bg-red-500'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </Card>
          </div>

          {/* failed checklist items */}
          <section className="space-y-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-body">
              {t.dailyReport.failedItemsTitle}
              <Badge tone={failed.length > 0 ? 'red' : 'green'}>{failed.length}</Badge>
            </h2>
            {failed.length === 0 ? (
              <p className="rounded-xl bg-good/10 p-3 text-sm font-semibold text-good">
                {t.dailyReport.noFailedItems}
              </p>
            ) : (
              <Card className="divide-y divide-hair p-0">
                {failed.map((f, i) => (
                  <div key={i} className="px-4 py-2.5 text-sm">
                    <p className="font-bold text-ink">
                      {f.inspections?.equipment?.name}{' '}
                      <span className="font-mono text-xs text-mute" dir="ltr">
                        {f.inspections?.equipment?.tag_number}
                      </span>
                    </p>
                    <p className="text-danger">
                      ✗ {f.item_text_snapshot}
                      {f.value && (
                        <span className="ms-1 font-bold" dir="auto">
                          ({f.value})
                        </span>
                      )}
                    </p>
                    {f.note && <p className="text-xs text-mute">{f.note}</p>}
                  </div>
                ))}
              </Card>
            )}
          </section>

          {/* full table */}
          <section className="space-y-2">
            <h2 className="text-base font-bold text-body">{t.dailyReport.table}</h2>
            <Card className="overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-edge bg-sunken text-body">
                    <th className="px-3 py-2.5 text-start font-bold">{t.dailyReport.colTime}</th>
                    <th className="px-3 py-2.5 text-start font-bold">{t.dailyReport.colEquipment}</th>
                    <th className="px-3 py-2.5 text-start font-bold">{t.dailyReport.colFactory}</th>
                    <th className="px-3 py-2.5 text-center font-bold">{t.dailyReport.colResult}</th>
                    <th className="px-3 py-2.5 text-start font-bold">{t.dailyReport.colInspector}</th>
                  </tr>
                </thead>
                <tbody>
                  {inspections.map((ins) => (
                    <tr key={ins.id} className="border-b border-hair last:border-0">
                      <td className="whitespace-nowrap px-3 py-2.5 text-body" dir="ltr">
                        {formatTime(ins.inspected_at)}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="font-semibold text-ink">{ins.equipment?.name}</span>{' '}
                        <span className="font-mono text-xs text-mute" dir="ltr">
                          {ins.equipment?.tag_number}
                        </span>
                        {ins.note && <span className="block text-xs text-mute">{ins.note}</span>}
                      </td>
                      <td className="px-3 py-2.5 text-body">
                        {ins.equipment?.location}
                        {ins.equipment?.area ? ` · ${ins.equipment.area}` : ''}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <Badge tone={ins.overall_result === 'pass' ? 'green' : 'red'}>
                          {ins.overall_result === 'pass' ? t.equipment.pass : t.equipment.fail}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 text-body">
                        {ins.inspector_name || ins.profiles?.name || '—'}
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
