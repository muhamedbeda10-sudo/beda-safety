import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { obsOverdue, wroteRisk } from '../lib/domain'
import { permitState } from '../lib/permits'
import { datePlusDays, formatDateOnly, formatDateTime, todayRiyadh } from '../lib/format'
import { licenceEnded } from '../lib/waste'
import { Badge, Card, ErrorBox, SectionTitle, Skeleton } from '../components/ui'
import { t, dbErrorMessage } from '../i18n/ar'

/** One thing that waits for somebody, and where to go for it. */
interface Item {
  key: string
  title: string
  /** what the user wrote may be Arabic, so it is kept apart from our own words */
  detail: string
  note?: string
  to: string
  tone: 'red' | 'amber'
}

/** Of each kind, so that many of one do not push the others off the page. */
const SHOWN = 3

interface Group {
  items: Item[]
  /** where the rest are, and what to call them */
  rest: { label: string; to: string }
}

/** The newest rejection first: it is the one nobody has seen yet. */
async function wiresOut(): Promise<Item[]> {
  const { data, error } = await supabase
    .from('equipment')
    .select('id, tag_number, location, out_of_service_at, out_of_service_reason')
    .eq('is_active', true)
    .not('out_of_service_at', 'is', null)
    .order('out_of_service_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((w) => ({
    key: 'wire' + w.id,
    title: `${t.look.wire} ${w.tag_number}`,
    detail: `${w.location} · ${formatDateTime(w.out_of_service_at!)}`,
    note: w.out_of_service_reason ?? '',
    to: `/equipment/${w.id}`,
    tone: 'red',
  }))
}

async function permitsLeftOpen(): Promise<Item[]> {
  const { data, error } = await supabase
    .from('work_permits')
    .select('id, permit_no, factory, status, valid_from, valid_to')
    .eq('status', 'open')
    .order('valid_to')
    .limit(500)
  if (error) throw error
  return (data ?? [])
    .filter((p) => permitState(p, Date.now()) === 'expired')
    .map((p) => ({
      key: 'permit' + p.id,
      title: `${t.look.permit} ${p.permit_no}`,
      detail: `${p.factory} · ${t.look.ended} ${formatDateTime(p.valid_to)}`,
      to: `/permits/${p.id}`,
      tone: 'red',
    }))
}

async function lateObservations(today: string): Promise<Item[]> {
  const { data, error } = await supabase
    .from('hse_observations')
    .select('status, due_date')
    .eq('status', 'open')
    .order('due_date')
    .limit(1000)
  if (error) throw error
  const late = (data ?? []).filter((o) => obsOverdue(o, today))
  if (late.length === 0) return []
  return [
    {
      key: 'obs',
      title: `${t.look.observations}: ${late.length}`,
      detail: `${t.look.oldest} ${formatDateOnly(late[0].due_date!)}`,
      to: '/observations?status=overdue',
      tone: 'red',
    },
  ]
}

async function assessments(me: string, approves: boolean, writes: boolean): Promise<Item[]> {
  const { data, error } = await supabase
    .from('risk_assessments')
    .select('id, title, assessed_by, submitted_by, written_by, submitted_at, approved_at, returned_at')
    .is('approved_at', null)
    .order('submitted_at')
  if (error) throw error
  // what came back to the writer goes before what others sent
  const returnedFirst = (data ?? []).sort((a, b) => Number(!!a.submitted_at) - Number(!!b.submitted_at))
  return returnedFirst.flatMap((a): Item[] => {
    const mine = wroteRisk(a, me)
    if (a.submitted_at) {
      if (!approves || mine) return []
      return [
        {
          key: 'risk' + a.id,
          title: t.look.approve,
          detail: `${t.look.sent} ${formatDateTime(a.submitted_at)}`,
          note: a.title,
          to: `/risk/${a.id}`,
          tone: 'amber',
        },
      ]
    }
    if (!a.returned_at || !writes || !mine) return []
    return [
      {
        key: 'risk' + a.id,
        title: t.look.returned,
        detail: formatDateTime(a.returned_at),
        note: a.title,
        to: `/risk/${a.id}`,
        tone: 'amber',
      },
    ]
  })
}

async function wasteLicences(today: string): Promise<Item[]> {
  const { data, error } = await supabase
    .from('waste_companies')
    .select('id, name, licence_expires_on')
    .eq('is_active', true)
    .lte('licence_expires_on', datePlusDays(today, 30))
    .order('licence_expires_on')
  if (error) throw error
  return (data ?? []).map((c) => {
    const ended = licenceEnded(c, today)
    return {
      key: 'licence' + c.id,
      title: ended ? t.look.licenceEnded : t.look.licenceEnding,
      detail: formatDateOnly(c.licence_expires_on!),
      note: c.name,
      to: '/waste/companies',
      tone: ended ? 'red' : 'amber',
    }
  })
}

async function wastePapers(today: string): Promise<Item[]> {
  const { data, error } = await supabase
    .from('waste_papers')
    .select('id, title, expires_on, company:waste_companies!waste_papers_company_id_fkey(name)')
    .eq('is_active', true)
    .lte('expires_on', datePlusDays(today, 30))
    .order('expires_on')
  if (error) throw error
  return data.map((p) => {
    const ended = p.expires_on! < today
    return {
      key: 'paper' + p.id,
      title: ended ? t.look.paperEnded : t.look.paperEnding,
      detail: formatDateOnly(p.expires_on!),
      note: [p.title, p.company?.name].filter(Boolean).join(' · '),
      to: `/waste/papers?state=${ended ? 'ended' : 'soon'}`,
      tone: ended ? 'red' : 'amber',
    }
  })
}

/** A line for each year, since the log shows a year at a time. */
async function unsignedPickups(): Promise<Item[]> {
  const page = 1000 // the service hands out no more at a time
  const byYear = new Map<string, string[]>()
  for (let from = 0, got = page; got === page; from += page) {
    const { data, error } = await supabase
      .from('waste_pickups')
      .select('picked_on')
      .is('cancelled_at', null)
      .filter('signed_forms', 'eq', '{}')
      .order('picked_on')
      .order('id')
      .range(from, from + page - 1)
    if (error) throw error
    got = data.length
    for (const p of data) {
      const year = p.picked_on.slice(0, 4)
      byYear.set(year, [...(byYear.get(year) ?? []), p.picked_on])
    }
  }
  return [...byYear].map(([year, days]) => ({
    key: 'unsigned' + year,
    title: `${t.look.unsigned} ${year}: ${days.length}`,
    detail: `${t.look.oldestPickup} ${formatDateOnly(days[0])}`,
    to: `/waste?form=missing&year=${year}`,
    tone: 'amber',
  }))
}

/**
 * The first thing on the home page: what waits for this person, worst first.
 * Each list is asked for only when the person may open it. Late inspections are
 * not repeated here, the figures below already lead to them.
 */
export function NeedsALook() {
  const { profile, can } = useAuth()
  const today = todayRiyadh()
  const me = profile?.id ?? ''
  const inspections = can('inspections.view') || can('reports.view')
  const permits = can('permits.view')
  const observations = can('observations.view')
  const approves = can('risk.approve')
  const writes = can('risk.edit')
  const waste = can('waste.view')
  const papers = can('waste.docs')

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['needs-a-look', me, today, inspections, permits, observations, approves, writes, waste, papers],
    queryFn: async () => {
      // one list that does not load, after a second try, must not hide the others
      let failed: unknown = null
      const orNone = (list: () => Promise<Item[]>) =>
        list().catch(list).catch((e: unknown): Item[] => {
          failed = e
          return []
        })
      const [wires, open, late, risk, licences, unsigned, ending] = await Promise.all([
        inspections ? orNone(wiresOut) : [],
        permits ? orNone(permitsLeftOpen) : [],
        observations ? orNone(() => lateObservations(today)) : [],
        approves || writes ? orNone(() => assessments(me, approves, writes)) : [],
        waste ? orNone(() => wasteLicences(today)) : [],
        waste ? orNone(unsignedPickups) : [],
        papers ? orNone(() => wastePapers(today)) : [],
      ])
      const groups: Group[] = [
        { items: wires, rest: { label: t.look.moreWires, to: '/equipment?status=out_of_service' } },
        { items: open, rest: { label: t.look.morePermits, to: '/permits?state=expired' } },
        // one line for all of them, there is never a rest
        { items: late, rest: { label: '', to: '/observations' } },
        { items: licences, rest: { label: t.look.moreLicences, to: '/waste/companies' } },
        { items: ending, rest: { label: t.look.morePapers, to: '/waste/papers' } },
        { items: risk, rest: { label: t.look.moreRisk, to: '/risk' } },
        { items: unsigned, rest: { label: t.look.moreYears, to: unsigned[SHOWN]?.to ?? '/waste' } },
      ]
      return { groups: groups.filter((g) => g.items.length > 0), failed }
    },
    // it is a list of what is waiting now: read again on every visit
    staleTime: 0,
    refetchInterval: 5 * 60 * 1000,
  })

  if (!(inspections || permits || observations || approves || writes || waste || can('risk.view'))) return null
  if (isPending) return <Skeleton className="h-24 rounded-2xl" />
  if (error && !data) {
    return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />
  }
  const { groups, failed } = data

  return (
    <section>
      <SectionTitle>{t.look.title}</SectionTitle>
      {failed !== null && (
        <div className="mb-3">
          <ErrorBox
            message={`${t.look.notAll} ${dbErrorMessage(failed)}`}
            onRetry={() => void refetch()}
          />
        </div>
      )}
      {(groups.length > 0 || failed === null) && (
        <Card className="p-0">
          {groups.length === 0 ? (
            <p className="px-4 py-3 text-sm font-semibold text-mute">{t.look.nothing}</p>
          ) : (
            <ul className="divide-y divide-hair">
              {groups.map((g) => (
                <Fragment key={g.rest.to}>
                  {g.items.slice(0, SHOWN).map((x) => (
                    <li key={x.key}>
                      <Link
                        to={x.to}
                        className="flex min-h-14 items-center gap-3 px-4 py-3 transition hover:bg-sunken"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-ink">{x.title}</p>
                          {x.note && (
                            <p className="line-clamp-2 text-sm text-body">
                              <bdi>{x.note}</bdi>
                            </p>
                          )}
                          <p className="text-sm text-mute">{x.detail}</p>
                        </div>
                        <Badge tone={x.tone}>{x.tone === 'red' ? t.look.now : t.look.waiting}</Badge>
                      </Link>
                    </li>
                  ))}
                  {g.items.length > SHOWN && (
                    <li>
                      <Link
                        to={g.rest.to}
                        className="flex min-h-14 items-center px-4 py-3 font-bold text-accent hover:bg-sunken"
                      >
                        {t.look.more}: {g.items.length - SHOWN} {g.rest.label}
                      </Link>
                    </li>
                  )}
                </Fragment>
              ))}
            </ul>
          )}
        </Card>
      )}
    </section>
  )
}
