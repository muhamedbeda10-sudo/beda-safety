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
import { Card, Spinner, ErrorBox } from '../components/ui'
import { t } from '../i18n/ar'
import { dbErrorMessage } from '../i18n/ar'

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

  // last 7 days buckets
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

function Tile({
  value,
  label,
  tone = 'slate',
  to,
}: {
  value: number
  label: string
  tone?: 'slate' | 'red' | 'amber' | 'emerald' | 'teal'
  to?: string
}) {
  const toneCls: Record<string, string> = {
    slate: 'text-slate-800',
    red: 'text-red-700',
    amber: 'text-amber-600',
    emerald: 'text-emerald-600',
    teal: 'text-teal-700',
  }
  const inner = (
    <Card className="h-full">
      <p className={`text-3xl font-extrabold ${toneCls[tone]}`}>{value}</p>
      <p className="mt-1 text-sm font-semibold text-slate-600">{label}</p>
    </Card>
  )
  return to ? (
    <Link to={to} className="block">
      {inner}
    </Link>
  ) : (
    inner
  )
}

export function DashboardPage() {
  const { profile, role } = useAuth()
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['dashboard-counts'],
    queryFn: fetchDashboard,
  })

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  const canScan = role === 'inspector' || role === 'admin'
  const maxDay = Math.max(1, ...data.last7.map((d) => d.count))
  const freqTotal = data.byFreq.daily + data.byFreq.weekly + data.byFreq.monthly

  return (
    <div className="space-y-4">
      <p className="text-lg font-bold text-slate-700">
        {t.dashboard.welcome} {profile?.name}
      </p>

      {canScan && (
        <Link
          to="/scan"
          className="flex items-center justify-center gap-3 rounded-2xl bg-teal-700 py-5 text-lg font-extrabold text-white shadow-md transition active:scale-[0.98]"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-7 w-7">
            <path
              strokeLinecap="round"
              d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M3 12h18"
            />
          </svg>
          {t.dashboard.scanNow}
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Tile value={data.total} label={t.dashboard.totalItems} tone="teal" to="/equipment" />
        <Tile value={data.overdue} label={t.dashboard.overdue} tone="red" to="/equipment?status=overdue" />
        <Tile value={data.dueToday} label={t.dashboard.dueToday} tone="amber" to="/equipment?status=due_today" />
        <Tile value={data.inspectedToday} label={t.dashboard.inspectedToday} tone="slate" to="/report" />
        <Tile value={data.passToday} label={t.dashboard.passedToday} tone="emerald" to="/report" />
        <Tile value={data.failToday} label={t.dashboard.failedToday} tone="red" to="/report" />
      </div>

      {/* last 7 days bar chart */}
      <Card>
        <p className="mb-3 text-sm font-bold text-slate-700">{t.dashboard.last7days}</p>
        <div className="flex items-end justify-between gap-1.5" style={{ height: 96 }}>
          {data.last7.map((d) => (
            <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-xs font-bold text-slate-500">{d.count || ''}</span>
              <div
                className="w-full rounded-t bg-teal-600"
                style={{ height: `${Math.max(4, (d.count / maxDay) * 72)}px` }}
                title={`${d.count}`}
              />
              <span className="text-[10px] text-slate-400">{shortDayLabel(d.date)}</span>
            </div>
          ))}
        </div>
      </Card>

      {/* by frequency */}
      <Card>
        <p className="mb-3 text-sm font-bold text-slate-700">{t.dashboard.byFrequency}</p>
        <div className="space-y-2">
          {(['daily', 'weekly', 'monthly'] as Frequency[]).map((f) => {
            const pct = freqTotal ? Math.round((data.byFreq[f] / freqTotal) * 100) : 0
            return (
              <div key={f}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="font-semibold text-slate-700">{t.frequency[f]}</span>
                  <span className="text-slate-500">{data.byFreq[f]}</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full rounded-full bg-teal-600" style={{ width: `${pct}%` }} />
                </div>
              </div>
            )
          })}
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Link
          to="/report"
          className="flex items-center justify-center gap-2 rounded-xl border border-teal-700 py-3 font-bold text-teal-700"
        >
          {t.dashboard.dailyReport}
        </Link>
        <Link
          to="/equipment"
          className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 py-3 font-bold text-slate-700"
        >
          {t.dashboard.totalItems}
        </Link>
      </div>
    </div>
  )
}
