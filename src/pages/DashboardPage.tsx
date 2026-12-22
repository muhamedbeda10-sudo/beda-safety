import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { todayRiyadh, riyadhDayRangeUtc, riyadhDateOf, datePlusDays } from '../lib/format'
import { useAuth } from '../auth/AuthProvider'
import { Card, ErrorBox, KpiCard, SectionTitle, Skeleton } from '../components/ui'
import { t, dbErrorMessage } from '../i18n/ar'
import { ObservationsDashboardCard } from './observations/ObservationsDashboardCard'
import { PermitsDashboardCard } from './permits/PermitsDashboardCard'
import { EQUIPMENT_CATEGORIES } from '../lib/domain'

/**
 * Chart palette. Status hues (overdue / due today / on track) are a reserved
 * status set — validated for colour-vision separation and 3:1 contrast against
 * the card surface. Magnitude bars use a single sequential hue (brand navy).
 */
const C = {
  overdue: '#b91c1c',
  dueToday: '#d97706',
  ok: '#047857',
  navy: '#153d7a',
  track: '#e2e8f0',
}

const TREND_DAYS = 14
const FAIL_WINDOW_DAYS = 30

interface Unit {
  id: string
  tag_number: string
  name: string
  location: string
  category: string
  next_due_date: string
}

interface DashboardData {
  units: Unit[]
  todayPass: number
  todayFail: number
  trend: { date: string; pass: number; fail: number }[]
  failingItems: { text: string; count: number }[]
}

async function fetchDashboard(): Promise<DashboardData> {
  const today = todayRiyadh()
  const { end } = riyadhDayRangeUtc(today)
  const trendStart = riyadhDayRangeUtc(datePlusDays(today, -(TREND_DAYS - 1))).start
  const failStart = riyadhDayRangeUtc(datePlusDays(today, -(FAIL_WINDOW_DAYS - 1))).start

  const [eqRes, insRes, failRes] = await Promise.all([
    supabase
      .from('equipment')
      .select('id, tag_number, name, location, category, next_due_date')
      .eq('is_active', true),
    supabase
      .from('inspections')
      .select('inspected_at, overall_result')
      .gte('inspected_at', trendStart)
      .lt('inspected_at', end),
    supabase
      .from('inspection_answers')
      .select('item_text_snapshot, inspections!inner(inspected_at)')
      .eq('result', 'not_ok')
      .gte('inspections.inspected_at', failStart)
      .lt('inspections.inspected_at', end),
  ])

  const err = eqRes.error ?? insRes.error ?? failRes.error
  if (err) throw err

  const buckets = new Map<string, { pass: number; fail: number }>()
  for (let d = TREND_DAYS - 1; d >= 0; d--) {
    buckets.set(datePlusDays(today, -d), { pass: 0, fail: 0 })
  }
  let todayPass = 0
  let todayFail = 0
  for (const ins of insRes.data ?? []) {
    const key = riyadhDateOf(ins.inspected_at)
    const b = buckets.get(key)
    if (b) {
      if (ins.overall_result === 'pass') b.pass += 1
      else b.fail += 1
    }
    if (key === today) {
      if (ins.overall_result === 'pass') todayPass += 1
      else todayFail += 1
    }
  }

  const failCounts = new Map<string, number>()
  for (const row of (failRes.data ?? []) as { item_text_snapshot: string }[]) {
    const label = (row.item_text_snapshot || '').trim()
    if (label) failCounts.set(label, (failCounts.get(label) ?? 0) + 1)
  }

  return {
    units: (eqRes.data ?? []) as Unit[],
    todayPass,
    todayFail,
    trend: [...buckets.entries()].map(([date, v]) => ({ date, ...v })),
    failingItems: [...failCounts.entries()]
      .map(([text, count]) => ({ text, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5),
  }
}

/** Whole days `date` is before `today` (negative = still in the future). */
function daysLate(date: string, today: string): number {
  const a = Date.parse(today + 'T00:00:00Z')
  const b = Date.parse(date + 'T00:00:00Z')
  return Math.round((a - b) / 86_400_000)
}

const icon = {
  box: 'M3 8l9-5 9 5v8l-9 5-9-5V8Zm9 5 9-5M12 13 3 8m9 5v8',
  alert: 'M12 9v4m0 4h.01M10.3 4.3 2.6 18a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z',
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  clipboard:
    'M9 5h6m-6 0a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m-6 9 2 2 4-4',
  check: 'M9 12l2 2 4-4M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  x: 'M15 9l-6 6m0-6 6 6M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
}

function Ic({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-6 w-6"
    >
      <path d={d} />
    </svg>
  )
}

/** Legend swatch + label — identity never rests on colour alone. */
function Key({ color, label, value }: { color: string; label: string; value?: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-body">
      <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
      {label}
      {value != null && <b className="tabular-nums text-ink">{value}</b>}
    </span>
  )
}

export function DashboardPage() {
  const { profile, can } = useAuth()
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['dashboard-counts'],
    queryFn: fetchDashboard,
  })

  const canViewReports = can('reports.view')
  const canSeeInspections = can('inspections.view') || canViewReports
  const reportTo = canViewReports ? '/report' : undefined
  const today = todayRiyadh()

  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  if (isPending) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-28 rounded-2xl" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      </div>
    )
  }

  const { units, todayPass, todayFail, trend, failingItems } = data
  const total = units.length
  const overdue = units.filter((u) => u.next_due_date < today).length
  const dueToday = units.filter((u) => u.next_due_date === today).length
  const onTrack = total - overdue - dueToday
  const compliance = total ? Math.round(((total - overdue) / total) * 100) : 100
  const inspectedToday = todayPass + todayFail

  // magnitude by factory, with the overdue share called out
  const byFactory = [...units.reduce((m, u) => {
    const e = m.get(u.location) ?? { total: 0, overdue: 0 }
    e.total += 1
    if (u.next_due_date < today) e.overdue += 1
    m.set(u.location, e)
    return m
  }, new Map<string, { total: number; overdue: number }>())]
    .map(([name, v]) => ({ name, ...v }))
    .sort((a, b) => b.total - a.total)
  const factoryMax = Math.max(1, ...byFactory.map((f) => f.total))

  const attention = units
    .filter((u) => u.next_due_date < today)
    .sort((a, b) => a.next_due_date.localeCompare(b.next_due_date))
    .slice(0, 5)

  const trendMax = Math.max(1, ...trend.map((d) => d.pass + d.fail))
  const failMax = Math.max(1, ...failingItems.map((f) => f.count))

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-mute">{t.dashboard.welcome}</p>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">{profile?.name}</h1>
      </div>

      {/* Somebody whose account is brand new, or who was only given the store,
          would otherwise be looking at a page of zeroes and wondering what
          broke. Say what is actually going on. */}
      {can('observations.view') && <ObservationsDashboardCard />}
      {can('permits.view') && <PermitsDashboardCard />}

      {!canSeeInspections && !can('observations.view') && !can('permits.view') && (
        <Card>
          <p className="font-bold text-ink">{t.dashboard.nothingHereTitle}</p>
          <p className="mt-1 text-sm text-mute">{t.dashboard.nothingHereHint}</p>
        </Card>
      )}

      {canSeeInspections && (
      <>
      {/* Hero: compliance, with the status split beside it */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <Card>
          <p className="text-xs font-bold uppercase tracking-wider text-faint">
            {t.dashboard.compliance}
          </p>
          <p className="mt-1 text-5xl font-extrabold text-ink">{compliance}%</p>
          <p className="mt-1 text-sm text-mute">
            {total - overdue} / {total} {t.dashboard.onSchedule}
          </p>
          <div className="mt-4 h-3 overflow-hidden rounded-full" style={{ background: C.track }}>
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${compliance}%`,
                background: compliance >= 90 ? C.ok : compliance >= 70 ? C.dueToday : C.overdue,
              }}
            />
          </div>
        </Card>

        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-faint">
              {t.dashboard.statusSplit}
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <Key color={C.overdue} label={t.dueStatus.overdue} value={overdue} />
              <Key color={C.dueToday} label={t.dueStatus.due_today} value={dueToday} />
              <Key color={C.ok} label={t.dueStatus.ok} value={onTrack} />
            </div>
          </div>
          {/* segmented bar — 2px surface gaps do the separating */}
          <div className="mt-4 flex h-4 gap-[2px] overflow-hidden rounded-full">
            {[
              { v: overdue, c: C.overdue, l: t.dueStatus.overdue },
              { v: dueToday, c: C.dueToday, l: t.dueStatus.due_today },
              { v: onTrack, c: C.ok, l: t.dueStatus.ok },
            ]
              .filter((s) => s.v > 0)
              .map((s) => (
                <div
                  key={s.l}
                  title={`${s.l}: ${s.v}`}
                  style={{ width: `${(s.v / Math.max(1, total)) * 100}%`, background: s.c }}
                />
              ))}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-hair pt-4 sm:grid-cols-4">
            {EQUIPMENT_CATEGORIES.filter(
              (cat) =>
                cat !== 'other' &&
                (['extinguisher', 'hose', 'panel', 'department'].includes(cat) ||
                  units.some((u) => u.category === cat)),
            ).map((cat) => (
              <div key={cat}>
                <p className="text-xl font-extrabold text-ink">
                  {units.filter((u) => u.category === cat).length}
                </p>
                <p className="text-xs font-semibold leading-tight text-mute">
                  {t.equipment.categories[cat]}
                </p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Stat tiles */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard icon={<Ic d={icon.box} />} value={total} label={t.dashboard.totalItems} tone="navy" to="/equipment" />
        <KpiCard icon={<Ic d={icon.alert} />} value={overdue} label={t.dashboard.overdue} tone="red" to="/equipment?status=overdue" />
        <KpiCard icon={<Ic d={icon.clock} />} value={dueToday} label={t.dashboard.dueToday} tone="orange" to="/equipment?status=due_today" />
        <KpiCard icon={<Ic d={icon.clipboard} />} value={inspectedToday} label={t.dashboard.inspectedToday} tone="navy" to={reportTo} />
        <KpiCard icon={<Ic d={icon.check} />} value={todayPass} label={t.dashboard.passedToday} tone="green" to={reportTo} />
        <KpiCard icon={<Ic d={icon.x} />} value={todayFail} label={t.dashboard.failedToday} tone="red" to={reportTo} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Inspections trend — stacked columns, pass stacked under fail */}
        <section>
          <SectionTitle
            action={
              <div className="flex gap-3">
                <Key color={C.ok} label={t.dailyReport.passed} />
                <Key color={C.overdue} label={t.dailyReport.failed} />
              </div>
            }
          >
            {t.dashboard.trend}
          </SectionTitle>
          <Card>
            <div className="flex items-end justify-between gap-1" style={{ height: 150 }}>
              {trend.map((d) => {
                const totalDay = d.pass + d.fail
                const h = (n: number) => (n / trendMax) * 118
                return (
                  <div key={d.date} className="flex flex-1 flex-col items-center gap-1.5">
                    <div
                      className="flex w-full max-w-[22px] flex-col justify-end gap-[2px]"
                      style={{ height: 122 }}
                      title={`${d.date} — ${t.dailyReport.passed}: ${d.pass}, ${t.dailyReport.failed}: ${d.fail}`}
                    >
                      {d.fail > 0 && (
                        <div
                          style={{
                            height: Math.max(3, h(d.fail)),
                            background: C.overdue,
                            borderRadius: '4px 4px 0 0',
                          }}
                        />
                      )}
                      {d.pass > 0 && (
                        <div
                          style={{
                            height: Math.max(3, h(d.pass)),
                            background: C.ok,
                            borderRadius: d.fail > 0 ? 0 : '4px 4px 0 0',
                          }}
                        />
                      )}
                      {totalDay === 0 && (
                        <div style={{ height: 3, background: C.track, borderRadius: 2 }} />
                      )}
                    </div>
                    <span className="text-[9px] font-semibold tabular-nums text-faint">
                      {d.date.slice(8)}
                    </span>
                  </div>
                )
              })}
            </div>
          </Card>
        </section>

        {/* Magnitude by factory — single sequential hue, values direct-labelled */}
        <section>
          <SectionTitle>{t.dashboard.byFactory}</SectionTitle>
          <Card className="space-y-3.5">
            {byFactory.map((f) => (
              <div key={f.name}>
                <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-semibold text-body">{f.name}</span>
                  <span className="flex items-baseline gap-2">
                    {f.overdue > 0 && (
                      <span className="text-xs font-bold" style={{ color: C.overdue }}>
                        {f.overdue} {t.dueStatus.overdue.toLowerCase()}
                      </span>
                    )}
                    <b className="tabular-nums text-ink">{f.total}</b>
                  </span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full" style={{ background: C.track }}>
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${(f.total / factoryMax) * 100}%`, background: C.navy }}
                  />
                </div>
              </div>
            ))}
          </Card>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Most-failed checklist items */}
        <section>
          <SectionTitle>{t.dashboard.topFailures}</SectionTitle>
          <Card className="space-y-3.5">
            {failingItems.length === 0 ? (
              <p className="py-6 text-center text-sm font-semibold text-faint">
                {t.dailyReport.noFailedItems}
              </p>
            ) : (
              failingItems.map((f) => (
                <div key={f.text}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate font-semibold text-body">{f.text}</span>
                    <b className="tabular-nums text-ink">{f.count}</b>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full" style={{ background: C.track }}>
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${(f.count / failMax) * 100}%`, background: C.overdue }}
                    />
                  </div>
                </div>
              ))
            )}
          </Card>
        </section>

        {/* Worst-overdue units */}
        <section>
          <SectionTitle
            action={
              overdue > 0 ? (
                <Link to="/equipment?status=overdue" className="text-xs font-bold text-accent">
                  {t.dashboard.viewAll}
                </Link>
              ) : undefined
            }
          >
            {t.dashboard.needsAttention}
          </SectionTitle>
          <Card className="p-0">
            {attention.length === 0 ? (
              <p className="py-10 text-center text-sm font-semibold text-faint">
                {t.dashboard.allOnTrack}
              </p>
            ) : (
              <ul className="divide-y divide-hair">
                {attention.map((u) => (
                  <li key={u.id}>
                    <Link
                      to={`/equipment/${u.id}`}
                      className="flex items-center gap-3 px-4 py-3 transition hover:bg-sunken"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-ink">{u.name}</p>
                        <p className="truncate font-mono text-xs text-faint" dir="ltr">
                          {u.tag_number} · {u.location}
                        </p>
                      </div>
                      <span
                        className="shrink-0 rounded-full px-2.5 py-1 text-xs font-bold text-white"
                        style={{ background: C.overdue }}
                      >
                        {daysLate(u.next_due_date, today)} {t.dashboard.daysLate}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>
      </div>
      </>
      )}
    </div>
  )
}
