import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { todayRiyadh } from '../lib/format'
import { useAuth } from '../auth/AuthProvider'
import { Card, Spinner, ErrorBox } from '../components/ui'
import { t, dbErrorMessage } from '../i18n/ar'

interface DashboardCounts {
  overdue: number
  dueToday: number
}

async function fetchCounts(): Promise<DashboardCounts> {
  const today = todayRiyadh()

  const [overdueRes, dueTodayRes] = await Promise.all([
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
  ])

  const err = overdueRes.error ?? dueTodayRes.error
  if (err) throw err

  return {
    overdue: overdueRes.count ?? 0,
    dueToday: dueTodayRes.count ?? 0,
  }
}

export function DashboardPage() {
  const { profile, role } = useAuth()
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['dashboard-counts'],
    queryFn: fetchCounts,
  })

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  const canScan = role === 'inspector' || role === 'admin'

  return (
    <div className="space-y-4">
      <p className="text-lg font-bold text-slate-700">
        {t.dashboard.welcome} {profile?.name}
      </p>

      <div className="grid grid-cols-2 gap-3">
        <Link to="/equipment?status=overdue">
          <Card className={data.overdue > 0 ? 'border-red-300 bg-red-50' : ''}>
            <p className="text-3xl font-extrabold text-red-700">{data.overdue}</p>
            <p className="mt-1 text-sm font-semibold text-slate-600">{t.dashboard.overdue}</p>
          </Card>
        </Link>
        <Link to="/equipment?status=due_today">
          <Card className={data.dueToday > 0 ? 'border-amber-300 bg-amber-50' : ''}>
            <p className="text-3xl font-extrabold text-amber-600">{data.dueToday}</p>
            <p className="mt-1 text-sm font-semibold text-slate-600">{t.dashboard.dueToday}</p>
          </Card>
        </Link>
      </div>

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
    </div>
  )
}
