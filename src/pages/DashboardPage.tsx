import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import {
  todayRiyadh,
  riyadhDayRangeUtc,
  riyadhDateOf,
  datePlusDays,
  shortDayLabel,
} from '../lib/format'
import type { Frequency } from '../lib/domain'
import { useAuth } from '../auth/AuthProvider'
import { Card, ErrorBox, KpiCard, SectionTitle, Skeleton } from '../components/ui'
import { t, dbErrorMessage } from '../i18n/ar'

interface DashboardData {
  total: number
  overdue: number
  dueToday: number
  inspectedToday: number
  passToday: number
  failToday: number
  last7: { date: string; count: number }[]
  byFreq: Record<Frequency, number>
}

const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

const ic = {
  box: (
    <svg viewBox="0 0 24 24" {...s} className="h-6 w-6">
      <path d="M3 8l9-5 9 5v8l-9 5-9-5V8Zm9 5 9-5M12 13 3 8m9 5v8" />
    </svg>
  ),
  alert: (
    <svg viewBox="0 0 24 24" {...s} className="h-6 w-6">
      <path d="M12 9v4m0 4h.01M10.3 4.3 2.6 18a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z" />
    </svg>
  ),
  clock: (
    <svg viewBox="0 0 24 24" {...s} className="h-6 w-6">
      <path d="M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
    </svg>
  ),
  clipboard: (
    <svg viewBox="0 0 24 24" {...s} className="h-6 w-6">
      <path d="M9 5h6m-6 0a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m-6 9 2 2 4-4" />
    </svg>
  ),
  check: (
    <svg viewBox="0 0 24 24" {...s} className="h-6 w-6">
      <path d="M9 12l2 2 4-4M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
    </svg>
  ),
  x: (
    <svg viewBox="0 0 24 24" {...s} className="h-6 w-6">
      <path d="M15 9l-6 6m0-6 6 6M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
    </svg>
  ),
}

async function fetchDashboard(): Promise<DashboardData> {
  const today = todayRiyadh()
  const { start, end } = riyadhDayRangeUtc(today)
  const weekStart = riyadhDayRangeUtc(datePlusDays(today, -6)).start

  const [totalRes, overdueRes, dueTodayRes, todayInsRes, weekInsRes, freqRes] = await Promise.all([
    supabase.from('equipment').select('id', { count: 'exact', head: true }).eq('is_active', true),
    supabase
      .from('equipment')
      .select('id', { count: 'exact', head: true })
      .eq('is_active', true)
      .lt('next_due_date', today),
    supabase
      .from('equipment')
      .select('id', { count: 'exact', head: true })
      .eq('is_active', true)
      .eq('next_due_date', today),
    supabase.from('inspections').select('overall_result').gte('inspected_at', start).lt('inspected_at', end),
    supabase
      .from('inspections')
      .select('inspected_at, overall_result')
      .gte('inspected_at', weekStart)
      .lt('inspected_at', end),
    supabase.from('equipment').select('frequency').eq('is_active', true),
  ])

  const err =
    totalRes.error ??
    overdueRes.error ??
    dueTodayRes.error ??
    todayInsRes.error ??
    weekInsRes.error ??
    freqRes.error
  if (err) throw err

  const todayIns = todayInsRes.data ?? []
  const passToday = todayIns.filter((i) => i.overall_result === 'pass').length

  const buckets = new Map<string, number>()
  for (let d = 6; d >= 0; d--) buckets.set(datePlusDays(today, -d), 0)
  for (const ins of weekInsRes.data ?? []) {
    const key = riyadhDateOf(ins.inspected_at)
    if (buckets.has(key)) buckets.set(key, (buckets.get(key) ?? 0) + 1)
  }

  const byFreq: Record<Frequency, number> = { daily: 0, weekly: 0, monthly: 0 }
  for (const eq of freqRes.data ?? []) {
    const f = eq.frequency as Frequency
    if (f in byFreq) byFreq[f] += 1
  }

  return {
    total: totalRes.count ?? 0,
    overdue: overdueRes.count ?? 0,
    dueToday: dueTodayRes.count ?? 0,
    inspectedToday: todayIns.length,
    passToday,
    failToday: todayIns.length - passToday,
    last7: [...buckets.entries()].map(([date, count]) => ({ date, count })),
    byFreq,
  }
}

export function DashboardPage() {
  const { profile, role } = useAuth()
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['dashboard-counts'],
    queryFn: fetchDashboard,
  })

  const canScan = role === 'inspector' || role === 'supervisor' || role === 'admin'
  const canViewReports = role === 'supervisor' || role === 'admin'
  const reportTo = canViewReports ? '/report' : undefined

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-slate-500">{t.dashboard.welcome}</p>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">{profile?.name}</h1>
      </div>

      {canScan && (
        <Link
          to="/scan"
          className="group relative flex items-center gap-4 overflow-hidden rounded-3xl bg-gradient-to-l from-teal-800 to-teal-600 p-5 text-white shadow-card transition active:scale-[0.99]"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20">
            <svg viewBox="0 0 24 24" {...s} className="h-8 w-8">
              <path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M3 12h18" />
            </svg>
          </div>
          <div className="flex-1">
            <p className="text-lg font-extrabold">{t.dashboard.scanNow}</p>
            <p className="text-sm text-white/75">{t.scan.hint}</p>
          </div>
          <svg viewBox="0 0 24 24" {...s} className="h-6 w-6 text-white/70 rtl:rotate-180">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </Link>
      )}

      {error ? (
        <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />
      ) : isPending ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <KpiCard icon={ic.box} value={data.total} label={t.dashboard.totalItems} tone="navy" to="/equipment" />
            <KpiCard icon={ic.alert} value={data.overdue} label={t.dashboard.overdue} tone="red" to="/equipment?status=overdue" />
            <KpiCard icon={ic.clock} value={data.dueToday} label={t.dashboard.dueToday} tone="orange" to="/equipment?status=due_today" />
            <KpiCard icon={ic.clipboard} value={data.inspectedToday} label={t.dashboard.inspectedToday} tone="navy" to={reportTo} />
            <KpiCard icon={ic.check} value={data.passToday} label={t.dashboard.passedToday} tone="green" to={reportTo} />
            <KpiCard icon={ic.x} value={data.failToday} label={t.dashboard.failedToday} tone="red" to={reportTo} />
          </div>

          <div className="grid gap-6 md:grid-cols-2 md:items-start">
          <section>
            <SectionTitle>{t.dashboard.last7days}</SectionTitle>
            <Card>
              <div className="flex items-end justify-between gap-2" style={{ height: 120 }}>
                {data.last7.map((d, i) => {
                  const max = Math.max(1, ...data.last7.map((x) => x.count))
                  const isToday = i === data.last7.length - 1
                  return (
                    <div key={d.date} className="flex flex-1 flex-col items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-500">{d.count || ''}</span>
                      <div
                        className={`w-full max-w-9 rounded-xl transition-all ${isToday ? 'bg-teal-700' : 'bg-teal-200'}`}
                        style={{ height: `${Math.max(6, (d.count / max) * 84)}px` }}
                      />
                      <span className="text-[10px] font-semibold text-slate-400">{shortDayLabel(d.date)}</span>
                    </div>
                  )
                })}
              </div>
            </Card>
          </section>

          <section>
            <SectionTitle>{t.dashboard.byFrequency}</SectionTitle>
            <Card className="space-y-3.5">
              {(['daily', 'weekly', 'monthly'] as Frequency[]).map((f) => {
                const total = data.byFreq.daily + data.byFreq.weekly + data.byFreq.monthly
                const pct = total ? Math.round((data.byFreq[f] / total) * 100) : 0
                return (
                  <div key={f}>
                    <div className="mb-1.5 flex justify-between text-sm">
                      <span className="font-semibold text-slate-700">{t.frequency[f]}</span>
                      <span className="font-bold text-slate-500 tabular-nums">{data.byFreq[f]}</span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-teal-600 transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })}
            </Card>
          </section>
          </div>

          <div className="grid grid-cols-2 gap-3 md:max-w-md">
            {canViewReports && (
              <Link to="/report" className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-4 font-bold text-slate-700 shadow-soft active:scale-[0.98]">
                {t.dashboard.dailyReport}
              </Link>
            )}
            <Link to="/equipment" className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-4 font-bold text-slate-700 shadow-soft active:scale-[0.98]">
              {t.nav.equipment}
            </Link>
          </div>
        </>
      )}
    </div>
  )
}
