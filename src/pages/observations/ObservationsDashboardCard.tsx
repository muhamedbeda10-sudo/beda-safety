import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { obsOverdue } from '../../lib/domain'
import { todayRiyadh } from '../../lib/format'
import { isMissingTable } from '../../lib/observations'
import { Card, Skeleton } from '../../components/ui'
import { t } from '../../i18n/ar'

interface OpenRow {
  status: string
  risk_level: string
  due_date: string | null
}

async function fetchOpen(): Promise<OpenRow[]> {
  const { data, error } = await supabase
    .from('hse_observations')
    .select('status, risk_level, due_date')
    .eq('status', 'open')
    .limit(2000)
  if (error) throw error
  return (data ?? []) as OpenRow[]
}

/**
 * Open observations on the dashboard. Its own query, so a database that has
 * not been migrated yet only hides this card instead of breaking the page.
 */
export function ObservationsDashboardCard() {
  const today = todayRiyadh()
  const { data, isPending, error } = useQuery({
    queryKey: ['dashboard-observations'],
    queryFn: fetchOpen,
    retry: (n, err) => !isMissingTable(err) && n < 2,
  })

  if (error) return null
  if (isPending) return <Skeleton className="h-24 rounded-2xl" />

  const stats = [
    { v: data.length, l: t.obs.kpiOpen, to: '/observations?status=open', cls: 'text-ink' },
    {
      v: data.filter((o) => o.risk_level === 'high').length,
      l: t.obs.kpiHighOpen,
      to: '/observations?status=open&level=high',
      cls: 'text-danger',
    },
    {
      v: data.filter((o) => obsOverdue(o, today)).length,
      l: t.obs.kpiOverdue,
      to: '/observations?status=overdue',
      cls: 'text-caution',
    },
  ]

  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wider text-faint">{t.obs.dashboardTitle}</p>
        <Link to="/observations" className="text-sm font-bold text-accent">
          {t.obs.viewAll}
        </Link>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {stats.map((s) => (
          <Link key={s.l} to={s.to} className="rounded-xl bg-sunken p-3 transition hover:bg-raised">
            <p className={`text-2xl font-extrabold tabular-nums ${s.cls}`}>{s.v}</p>
            <p className="text-xs font-semibold leading-tight text-mute">{s.l}</p>
          </Link>
        ))}
      </div>
    </Card>
  )
}
