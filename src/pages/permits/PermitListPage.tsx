import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import { FACTORIES, type WorkPermit } from '../../lib/domain'
import { datePlusDays, formatDateTime, todayRiyadh } from '../../lib/format'
import { isMissingTable } from '../../lib/observations'
import {
  PERMIT_STATE_TONE,
  PERMIT_TYPES,
  PERMIT_TYPE_LABELS,
  exportPermitLog,
  permitState,
  typesLabel,
  type PermitState,
} from '../../lib/permits'
import {
  Badge,
  EmptyState,
  ErrorBox,
  KpiCard,
  PageHeader,
  SkeletonList,
  Card,
  btnPrimary,
  btnSecondary,
  inputCls,
  selectCls,
} from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'

const MAX_ROWS = 3000

async function fetchPermits(): Promise<WorkPermit[]> {
  const { data, error } = await supabase
    .from('work_permits')
    .select('*')
    .order('issued_on', { ascending: false })
    .order('seq', { ascending: false })
    .limit(MAX_ROWS)
  if (error) throw error
  return (data ?? []) as WorkPermit[]
}

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-6 w-6" aria-hidden>
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
)

const STATES: PermitState[] = ['active', 'expired', 'upcoming', 'closed', 'cancelled']

/** The permit-to-work log: every permit issued, filterable, exportable to Excel. */
export function PermitListPage() {
  const { can } = useAuth()
  const canEdit = can('permits.edit')
  const today = todayRiyadh()
  const [params, setParams] = useSearchParams()
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  const q = params.get('q') ?? ''
  const state = params.get('state') ?? ''
  const type = params.get('type') ?? ''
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
    queryKey: ['permits'],
    queryFn: fetchPermits,
    // a permit expires on the clock, not on a change of data
    refetchInterval: 5 * 60 * 1000,
  })
  const all = useMemo(() => data ?? [], [data])
  const now = Date.now()

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return all.filter((p) => {
      if (state && permitState(p, now) !== state) return false
      if (type && !p.permit_types.includes(type)) return false
      if (factory && p.factory !== factory) return false
      if (from && p.issued_on < from) return false
      if (to && p.issued_on > to) return false
      if (needle) {
        const hay = [p.permit_no, p.location, p.work_description, p.contractor, p.performer, p.issuer]
          .join(' ')
          .toLowerCase()
        if (!hay.includes(needle)) return false
      }
      return true
    })
  }, [all, q, state, type, factory, from, to, now])

  const kpi = useMemo(() => {
    const since = datePlusDays(today, -30)
    return {
      active: all.filter((p) => permitState(p, now) === 'active').length,
      expired: all.filter((p) => permitState(p, now) === 'expired').length,
      today: all.filter((p) => p.issued_on === today).length,
      month: all.filter((p) => p.issued_on >= since).length,
    }
  }, [all, today, now])

  const factories = useMemo(
    () => [...new Set([...(FACTORIES as readonly string[]), ...all.map((p) => p.factory)])].filter(Boolean),
    [all],
  )
  const anyFilter = !!(q || state || type || factory || from || to)

  async function exportLog() {
    setExportError(null)
    setExporting(true)
    try {
      const note = [
        state && t.permits.states[state],
        type && PERMIT_TYPE_LABELS[type as keyof typeof PERMIT_TYPE_LABELS],
        factory,
        from && `${t.obs.from} ${from}`,
        to && `${t.obs.to} ${to}`,
        q && `"${q}"`,
      ]
        .filter(Boolean)
        .join(' · ')
      await exportPermitLog(filtered, { today, filterNote: note || t.common.all })
    } catch (err) {
      setExportError(dbErrorMessage(err))
    } finally {
      setExporting(false)
    }
  }

  if (error) {
    return (
      <div className="space-y-4">
        <PageHeader title={t.permits.title} subtitle={t.permits.subtitle} />
        <ErrorBox
          message={isMissingTable(error) ? t.permits.pendingMigration : dbErrorMessage(error)}
          onRetry={() => void refetch()}
        />
      </div>
    )
  }

  const toggle = (s: string) => setParam('state', state === s ? '' : s)

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.permits.title}
        subtitle={t.permits.subtitle}
        action={
          canEdit && (
            <Link to="/permits/new" className={`${btnPrimary} whitespace-nowrap`}>
              + <span className="hidden sm:inline">{t.permits.add}</span>
            </Link>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button type="button" className="text-start" onClick={() => toggle('active')}>
          <KpiCard tone="green" value={kpi.active} label={t.permits.kpiActive} icon={icon('m5 13 4 4L19 7')} />
        </button>
        <button type="button" className="text-start" onClick={() => toggle('expired')}>
          <KpiCard
            tone="red"
            value={kpi.expired}
            label={t.permits.kpiExpired}
            icon={icon('M12 8v4l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z')}
          />
        </button>
        <button type="button" className="text-start" onClick={() => setParam('from', from === today ? '' : today)}>
          <KpiCard
            tone="navy"
            value={kpi.today}
            label={t.permits.kpiToday}
            icon={icon('M8 7V3m8 4V3M4 11h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z')}
          />
        </button>
        <KpiCard
          tone="slate"
          value={kpi.month}
          label={t.permits.kpi30}
          icon={icon('M9 12h6m-6 4h6M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z')}
        />
      </div>

      <Card className="space-y-3 p-4">
        <input
          type="search"
          dir="auto"
          className={inputCls}
          placeholder={t.permits.searchPlaceholder}
          aria-label={t.permits.searchPlaceholder}
          value={q}
          onChange={(e) => setParam('q', e.target.value)}
        />
        <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
          <select aria-label={t.permits.status} className={selectCls} value={state} onChange={(e) => setParam('state', e.target.value)}>
            <option value="">{t.permits.allStates}</option>
            {STATES.map((s) => (
              <option key={s} value={s}>
                {t.permits.states[s]}
              </option>
            ))}
          </select>
          <select aria-label={t.permits.types} className={selectCls} value={type} onChange={(e) => setParam('type', e.target.value)}>
            <option value="">{t.permits.allTypes}</option>
            {PERMIT_TYPES.map((x) => (
              <option key={x} value={x}>
                {PERMIT_TYPE_LABELS[x]}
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
            onClick={() => void exportLog()}
          >
            {exporting ? t.obs.exporting : t.permits.exportLog}
          </button>
        </div>
        {exportError && <ErrorBox message={exportError} />}
      </Card>

      {isPending ? (
        <SkeletonList rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyState message={all.length ? t.permits.empty : t.permits.emptyAll} />
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 xl:grid-cols-[repeat(2,minmax(0,1fr))]">
          {filtered.map((p) => {
            const st = permitState(p, now)
            return (
              <li key={p.id} className="min-w-0">
                <Link
                  to={`/permits/${p.id}`}
                  className={`block rounded-2xl border bg-surface p-3 shadow-soft transition hover:border-accent/40 active:scale-[0.995] ${
                    st === 'expired' ? 'border-danger/40' : 'border-hair'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-extrabold text-ink" dir="ltr">
                      {p.permit_no}
                    </span>
                    <Badge tone={PERMIT_STATE_TONE[st]}>{t.permits.states[st]}</Badge>
                    {p.factory && <Badge tone="slate">{p.factory}</Badge>}
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-body" dir="auto">
                    {p.work_description}
                  </p>
                  <p className="mt-1 truncate text-xs font-semibold text-mute">{typesLabel(p.permit_types)}</p>
                  <p className="mt-1 truncate text-xs text-faint">
                    {formatDateTime(p.valid_from)} → {formatDateTime(p.valid_to)}
                    {p.location && (
                      <>
                        {' '}· <span dir="auto">{p.location}</span>
                      </>
                    )}
                    {(p.contractor || p.performer) && (
                      <>
                        {' '}· <span dir="auto">{p.contractor || p.performer}</span>
                      </>
                    )}
                  </p>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
