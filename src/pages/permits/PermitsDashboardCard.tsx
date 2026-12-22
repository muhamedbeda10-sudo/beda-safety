import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { todayRiyadh } from '../../lib/format'
import { isMissingTable } from '../../lib/observations'
import { permitState } from '../../lib/permits'
import { Card, Skeleton } from '../../components/ui'
import { t } from '../../i18n/ar'

interface Row {
  status: string
  valid_from: string
  valid_to: string
  issued_on: string
}

async function fetchRecent(): Promise<Row[]> {
  const { data, error } = await supabase
    .from('work_permits')
    .select('status, valid_from, valid_to, issued_on')
    .eq('status', 'open')
    .limit(2000)
  if (error) throw error
  return (data ?? []) as Row[]
}

/** Open permits on the dashboard; an expired one left open is the alarm. */
export function PermitsDashboardCard() {
  const today = todayRiyadh()
  const { data, isPending, error } = useQuery({
    queryKey: ['dashboard-permits'],
    queryFn: fetchRecent,
    retry: (n, err) => !isMissingTable(err) && n < 2,
    refetchInterval: 5 * 60 * 1000,
  })

  if (error) return null
  if (isPending) return <Skeleton className="h-24 rounded-2xl" />

  const now = Date.now()
  const stats = [
    {
      v: data.filter((p) => permitState(p, now) === 'active').length,
      l: t.permits.kpiActive,
      to: '/permits?state=active',
      cls: 'text-good',
    },
    {
      v: data.filter((p) => permitState(p, now) === 'expired').length,
      l: t.permits.kpiExpired,
      to: '/permits?state=expired',
      cls: 'text-danger',
    },
    {
      v: data.filter((p) => p.issued_on === today).length,
      l: t.permits.kpiToday,
      to: `/permits?from=${today}`,
      cls: 'text-ink',
    },
  ]

  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wider text-faint">{t.permits.dashboardTitle}</p>
        <Link to="/permits" className="text-sm font-bold text-accent">
          {t.permits.viewAll}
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
