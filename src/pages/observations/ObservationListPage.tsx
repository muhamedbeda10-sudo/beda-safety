import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import { FACTORIES, OBS_LEVELS, obsOverdue, type HseObservation } from '../../lib/domain'
import { datePlusDays, formatDateOnly, todayRiyadh } from '../../lib/format'
import { isMissingTable, useSignedPhotos } from '../../lib/observations'
import { exportObservationRegister } from '../../lib/observationExcel'
import {
  Badge,
  Card,
  EmptyState,
  ErrorBox,
  KpiCard,
  PageHeader,
  SkeletonList,
  btnPrimary,
  btnSecondary,
  inputCls,
  selectCls,
} from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'
import { ObsLevelBadge } from './ObsRiskMatrix'

const MAX_ROWS = 2000

async function fetchObservations(): Promise<HseObservation[]> {
  const { data, error } = await supabase
    .from('hse_observations')
    .select('*')
    .order('observed_on', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(MAX_ROWS)
  if (error) throw error
  return (data ?? []) as HseObservation[]
}

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-6 w-6" aria-hidden>
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
)

function Thumb({ path }: { path: string | undefined }) {
  const { data } = useSignedPhotos(path ? [path] : [])
  return (
    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-raised">
      {path && data?.[path] ? (
        <img src={data[path]} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-faint">
          {icon('M3 8a2 2 0 0 1 2-2h2l1.5-2h7L17 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8Zm9 9a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z')}
        </div>
      )}
    </div>
  )
}

export function ObservationListPage() {
  const { can } = useAuth()
  const canEdit = can('observations.edit')
  const today = todayRiyadh()
  const [params, setParams] = useSearchParams()
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  const q = params.get('q') ?? ''
  const status = params.get('status') ?? ''
  const level = params.get('level') ?? ''
  const factory = params.get('factory') ?? ''
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''

  function setParam(key: string, value: string) {
    setParams(
      (p) => {
        const next = new URLSearchParams(p)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )
  }

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['observations'],
    queryFn: fetchObservations,
  })

  const all = useMemo(() => data ?? [], [data])

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return all.filter((o) => {
      if (status === 'overdue' ? !obsOverdue(o, today) : status && o.status !== status) return false
      if (level && o.risk_level !== level) return false
      if (factory && o.factory !== factory) return false
      if (from && o.observed_on < from) return false
      if (to && o.observed_on > to) return false
      if (needle) {
        const hay = [o.report_no, o.location, o.description, o.responsible, o.corrective_action, o.observer_name]
          .join(' ')
          .toLowerCase()
        if (!hay.includes(needle)) return false
      }
      return true
    })
  }, [all, q, status, level, factory, from, to, today])

  const kpi = useMemo(() => {
    const since = datePlusDays(today, -30)
    return {
      open: all.filter((o) => o.status === 'open').length,
      highOpen: all.filter((o) => o.status === 'open' && o.risk_level === 'high').length,
      overdue: all.filter((o) => obsOverdue(o, today)).length,
      closed30: all.filter((o) => o.status === 'closed' && (o.closed_on ?? '') >= since).length,
    }
  }, [all, today])

  const factories = useMemo(
    () => [...new Set([...(FACTORIES as readonly string[]), ...all.map((o) => o.factory)])].filter(Boolean),
    [all],
  )
  const anyFilter = !!(q || status || level || factory || from || to)

  async function exportRegister() {
    setExportError(null)
    setExporting(true)
    try {
      const note = [
        status && (status === 'overdue' ? t.obs.overdue : status === 'open' ? t.obs.open : t.obs.closed),
        level && t.obs.levels[level],
        factory,
        from && `${t.obs.from} ${from}`,
        to && `${t.obs.to} ${to}`,
        q && `"${q}"`,
      ]
        .filter(Boolean)
        .join(' · ')
      await exportObservationRegister(filtered, { today, filterNote: note || t.common.all })
    } catch (err) {
      setExportError(dbErrorMessage(err))
    } finally {
      setExporting(false)
    }
  }

  if (error) {
    return (
      <div className="space-y-4">
        <PageHeader title={t.obs.title} subtitle={t.obs.subtitle} />
        <ErrorBox
          message={isMissingTable(error) ? t.obs.pendingMigration : dbErrorMessage(error)}
          onRetry={() => void refetch()}
        />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.obs.title}
        subtitle={t.obs.subtitle}
        action={
          canEdit && (
            <Link to="/observations/new" className={`${btnPrimary} whitespace-nowrap`}>
              + <span className="hidden sm:inline">{t.obs.add}</span>
            </Link>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button type="button" className="text-start" onClick={() => setParam('status', status === 'open' ? '' : 'open')}>
          <KpiCard tone="navy" value={kpi.open} label={t.obs.kpiOpen} icon={icon('M12 8v4l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z')} />
        </button>
        <button
          type="button"
          className="text-start"
          onClick={() =>
            setParams(
              (p) => {
                const next = new URLSearchParams(p)
                if (level === 'high' && status === 'open') {
                  next.delete('level')
                  next.delete('status')
                } else {
                  next.set('level', 'high')
                  next.set('status', 'open')
                }
                return next
              },
              { replace: true },
            )
          }
        >
          <KpiCard tone="red" value={kpi.highOpen} label={t.obs.kpiHighOpen} icon={icon('M10.3 4.3 2.6 17.6A1.5 1.5 0 0 0 3.9 20h16.2a1.5 1.5 0 0 0 1.3-2.4L13.7 4.3a1.5 1.5 0 0 0-2.6 0ZM12 9v4m0 3h.01')} />
        </button>
        <button type="button" className="text-start" onClick={() => setParam('status', status === 'overdue' ? '' : 'overdue')}>
          <KpiCard tone="orange" value={kpi.overdue} label={t.obs.kpiOverdue} icon={icon('M8 7V3m8 4V3M4 11h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z')} />
        </button>
        <button type="button" className="text-start" onClick={() => setParam('status', status === 'closed' ? '' : 'closed')}>
          <KpiCard tone="green" value={kpi.closed30} label={t.obs.kpiClosed30} icon={icon('m5 13 4 4L19 7')} />
        </button>
      </div>

      <Card className="space-y-3 p-4">
        <input
          type="search"
          dir="auto"
          className={inputCls}
          placeholder={t.obs.searchPlaceholder}
          value={q}
          onChange={(e) => setParam('q', e.target.value)}
        />
        <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
          <select aria-label={t.obs.status} className={selectCls} value={status} onChange={(e) => setParam('status', e.target.value)}>
            <option value="">{t.obs.filterAllStatus}</option>
            <option value="open">{t.obs.open}</option>
            <option value="overdue">{t.obs.overdue}</option>
            <option value="closed">{t.obs.closed}</option>
          </select>
          <select aria-label={t.obs.risk} className={selectCls} value={level} onChange={(e) => setParam('level', e.target.value)}>
            <option value="">{t.obs.filterAllLevels}</option>
            {OBS_LEVELS.map((lv) => (
              <option key={lv} value={lv}>
                {t.obs.levels[lv]}
              </option>
            ))}
          </select>
          <select aria-label={t.obs.factory} className={selectCls} value={factory} onChange={(e) => setParam('factory', e.target.value)}>
            <option value="">{t.obs.filterAllFactories}</option>
            {factories.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
          <input aria-label={t.obs.from} title={t.obs.from} type="date" className={inputCls} value={from} onChange={(e) => setParam('from', e.target.value)} />
          <input aria-label={t.obs.to} title={t.obs.to} type="date" className={inputCls} value={to} onChange={(e) => setParam('to', e.target.value)} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-mute">
            {filtered.length} {t.common.of} {all.length}
            {anyFilter && (
              <button type="button" className="ms-3 font-bold text-accent" onClick={() => setParams({}, { replace: true })}>
                {t.common.all}
              </button>
            )}
          </p>
          <button
            type="button"
            className={`${btnSecondary} h-10 text-sm`}
            disabled={exporting || filtered.length === 0}
            onClick={() => void exportRegister()}
          >
            {exporting ? t.obs.exporting : t.obs.exportRegister}
          </button>
        </div>
        {exportError && <ErrorBox message={exportError} />}
      </Card>

      {isPending ? (
        <SkeletonList rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyState message={all.length ? t.obs.empty : t.obs.emptyAll} />
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 xl:grid-cols-[repeat(2,minmax(0,1fr))]">
          {filtered.map((o) => {
            const overdue = obsOverdue(o, today)
            return (
              <li key={o.id} className="min-w-0">
                <Link
                  to={`/observations/${o.id}`}
                  className="flex gap-3 rounded-2xl border border-hair bg-surface p-3 shadow-soft transition hover:border-accent/40 active:scale-[0.995]"
                >
                  <Thumb path={o.before_photos[0]} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-extrabold text-ink" dir="ltr">{o.report_no}</span>
                      <ObsLevelBadge level={o.risk_level} />
                      <Badge tone={o.status === 'closed' ? 'green' : 'red'}>
                        {o.status === 'closed' ? t.obs.closed : t.obs.open}
                      </Badge>
                      {overdue && <Badge tone="orange">{t.obs.overdue}</Badge>}
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-body" dir="auto">
                      {o.description}
                    </p>
                    <p className="mt-1 truncate text-xs text-faint">
                      {formatDateOnly(o.observed_on)} · {o.factory}
                      {o.location && <> · <span dir="auto">{o.location}</span></>}
                      {o.responsible && <> · {t.obs.responsible}: <span dir="auto">{o.responsible}</span></>}
                    </p>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
