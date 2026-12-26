import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { factoryOfGate, obsOverdue } from '../lib/domain'
import { fetchIsHoliday } from '../lib/holidays'
import {
  formatDateOnly,
  formatDateTime,
  formatTime,
  riyadhDayRangeUtc,
  todayRiyadh,
} from '../lib/format'
import {
  Badge,
  Card,
  EmptyState,
  ErrorBox,
  SectionTitle,
  Skeleton,
  btnPrimary,
  btnSecondary,
} from '../components/ui'
import { t, dbErrorMessage } from '../i18n/ar'

async function fetchWalk(factory: string, today: string) {
  const { data: areas, error } = await supabase
    .from('equipment')
    .select('id, name, area, frequency, next_due_date')
    .eq('is_active', true)
    .eq('category', 'department')
    .eq('location', factory)
    .order('name')
  if (error) throw error
  if (!areas || areas.length === 0) return []

  const day = riyadhDayRangeUtc(today)
  const { data: checks, error: err } = await supabase
    .from('inspections')
    .select('equipment_id, inspected_at, overall_result')
    .in(
      'equipment_id',
      areas.map((a) => a.id),
    )
    .gte('inspected_at', day.start)
    .lt('inspected_at', day.end)
    .order('inspected_at', { ascending: false })
  if (err) throw err
  const holiday = await fetchIsHoliday(today)
  return areas.map((a) => ({
    ...a,
    check: checks?.find((c) => c.equipment_id === a.id) ?? null,
    // a day of rest holds back the daily walk only, as on the home page
    expected: a.next_due_date <= today && !(holiday && a.frequency === 'daily'),
  }))
}

const SHOWN = 50

async function fetchOpenObservations(factory: string) {
  const { data, count, error } = await supabase
    .from('hse_observations')
    .select('id, description, location, responsible, status, due_date', { count: 'exact' })
    .eq('status', 'open')
    .eq('factory', factory)
    .order('due_date', { nullsFirst: false })
    .limit(SHOWN)
  if (error) throw error
  return { rows: data ?? [], count: count ?? 0 }
}

/**
 * What opens when the code on a factory's gate is scanned: where you are, what
 * is left of today's walk, and what is still open here. An area is inspected by
 * scanning its own code, as everywhere else, so nothing here opens a form for it.
 */
export function GatePage() {
  const { code } = useParams<{ code: string }>()
  const { can } = useAuth()
  const factory = factoryOfGate(code ?? '')
  const today = todayRiyadh()
  const inspections = can('inspections.view') || can('inspections.submit') || can('reports.view')
  const observations = can('observations.view')

  const walk = useQuery({
    queryKey: ['gate-walk', factory, today],
    queryFn: () => fetchWalk(factory!, today),
    enabled: !!factory && inspections,
    staleTime: 0,
  })
  const open = useQuery({
    queryKey: ['gate-observations', factory],
    queryFn: () => fetchOpenObservations(factory!),
    enabled: !!factory && observations,
    staleTime: 0,
  })

  if (!factory) return <ErrorBox message={t.gate.unknown} />

  const done = walk.data?.filter((a) => a.check).length ?? 0
  const expected = walk.data?.filter((a) => a.check || a.expected).length ?? 0
  // what is still to walk stands first, then what was done, then what is not for today
  const rank = (a: { check: unknown; expected: boolean }) => (a.check ? 1 : a.expected ? 0 : 2)
  const areas = [...(walk.data ?? [])].sort((a, b) => rank(a) - rank(b))

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Card className="text-center">
        <p className="text-sm text-mute">{t.gate.youAreAt}</p>
        <h1 className="hd-figure hd-figure-lg text-ink">
          {t.gate.factory} {factory}
        </h1>
        <p className="mt-1 text-sm text-mute">{formatDateTime(new Date().toISOString())}</p>
      </Card>

      <div className="flex flex-col gap-3 sm:flex-row">
        {can('observations.edit') && (
          <Link
            to={`/observations/new?factory=${encodeURIComponent(factory)}`}
            className={`${btnPrimary} flex-1`}
          >
            {t.gate.observe}
          </Link>
        )}
        {can('inspections.submit') && (
          <Link to="/scan" className={`${btnSecondary} flex-1`}>
            {t.gate.scanArea}
          </Link>
        )}
      </div>

      {inspections && (
        <section>
          <SectionTitle>
            {t.gate.walk}
            {expected > 0 && (
              <span className="ms-2 text-sm font-normal text-mute">
                {done} {t.common.of} {expected}
              </span>
            )}
          </SectionTitle>
          {walk.isPending ? (
            <Skeleton className="h-32 rounded-2xl" />
          ) : walk.error ? (
            <ErrorBox message={dbErrorMessage(walk.error)} onRetry={() => void walk.refetch()} />
          ) : walk.data.length === 0 ? (
            <EmptyState message={t.gate.noAreas} />
          ) : (
            <Card className="p-0">
              {expected > 0 && (
                <div aria-hidden className="mx-4 mt-4 mb-1 h-2 overflow-hidden rounded-full bg-raised">
                  <div className="h-full rounded-full bg-good-fill" style={{ width: `${(done / expected) * 100}%` }} />
                </div>
              )}
              <ul className="divide-y divide-hair">
                {areas.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-ink">
                        <bdi>{a.name}</bdi>
                      </p>
                      <p className="text-sm text-mute">
                        {a.check ? formatTime(a.check.inspected_at) : <bdi>{a.area}</bdi>}
                      </p>
                    </div>
                    {a.check ? (
                      <Badge tone={a.check.overall_result === 'pass' ? 'green' : 'red'}>
                        {a.check.overall_result === 'pass' ? t.gate.done : t.gate.doneNotOk}
                      </Badge>
                    ) : !a.expected ? (
                      <Badge tone="slate">{t.gate.notToday}</Badge>
                    ) : (
                      <Badge tone="amber">{t.gate.left}</Badge>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>
      )}

      {observations && (
        <section>
          <SectionTitle>
            {t.gate.stillOpen} {factory}
            {!!open.data?.count && (
              <span className="ms-2 text-sm font-normal text-mute">{open.data.count}</span>
            )}
          </SectionTitle>
          {open.isPending ? (
            <Skeleton className="h-24 rounded-2xl" />
          ) : open.error ? (
            <ErrorBox message={dbErrorMessage(open.error)} onRetry={() => void open.refetch()} />
          ) : open.data.rows.length === 0 ? (
            <EmptyState message={t.gate.noneOpen} />
          ) : (
            <Card className="p-0">
              <ul className="divide-y divide-hair">
                {open.data.rows.map((o) => {
                  const late = obsOverdue(o, today)
                  return (
                    <li key={o.id}>
                      <Link
                        to={`/observations/${o.id}`}
                        className="flex items-center gap-3 px-4 py-3 transition hover:bg-sunken"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 font-bold text-ink" dir="auto">
                            {o.description}
                          </p>
                          <p className="text-sm text-mute">
                            <bdi>{[o.location, o.responsible].filter(Boolean).join(' · ')}</bdi>
                            {o.due_date &&
                              `${o.location || o.responsible ? ' · ' : ''}${t.gate.due} ${formatDateOnly(o.due_date)}`}
                          </p>
                        </div>
                        <Badge tone={late ? 'red' : 'amber'}>{late ? t.gate.late : t.gate.open}</Badge>
                      </Link>
                    </li>
                  )
                })}
                {open.data.count > open.data.rows.length && (
                  <li>
                    <Link
                      to={`/observations?status=open&factory=${encodeURIComponent(factory)}`}
                      className="flex min-h-14 items-center px-4 py-3 font-bold text-accent hover:bg-sunken"
                    >
                      {t.gate.all}
                    </Link>
                  </li>
                )}
              </ul>
            </Card>
          )}
        </section>
      )}
    </div>
  )
}
