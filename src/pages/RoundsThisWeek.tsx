import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { fetchIsHoliday } from '../lib/holidays'
import { FACTORIES, type EquipmentCategory } from '../lib/domain'
import {
  datePlusDays,
  formatDateOnly,
  riyadhDateOf,
  riyadhDayRangeUtc,
  saturdayOf,
  todayRiyadh,
} from '../lib/format'
import { Badge, Card, ErrorBox, SectionTitle, Skeleton, tableCls } from '../components/ui'
import { t, dbErrorMessage } from '../i18n/ar'

/** What the safety people walk round to, in the order of their week. */
const ROUNDS: EquipmentCategory[] = ['first_aid', 'wire', 'pump_room', 'department']

interface Unit {
  id: string
  category: string
  location: string
  frequency: string
  next_due_date: string
  out_of_service_at: string | null
}

interface Cell {
  done: number
  expected: number
}

interface Row {
  key: string
  category: string
  daily: boolean
  cells: Record<string, Cell>
}

async function fetchRounds(today: string): Promise<Row[]> {
  const start = saturdayOf(today)
  const { data: units, error } = await supabase
    .from('equipment')
    .select('id, category, location, frequency, next_due_date, out_of_service_at')
    .eq('is_active', true)
    .in('category', ROUNDS)
  if (error) throw error
  if (!units || units.length === 0) return []

  const { data: checks, error: err } = await supabase
    .from('inspections')
    .select('equipment_id, inspected_at, equipment!inner(category)')
    .in('equipment.category', ROUNDS)
    .gte('inspected_at', riyadhDayRangeUtc(start).start)
    .lt('inspected_at', riyadhDayRangeUtc(today).end)
    .order('inspected_at', { ascending: false })
  if (err) throw err

  const lastCheck = new Map<string, string>()
  for (const c of checks ?? []) {
    if (!lastCheck.has(c.equipment_id)) lastCheck.set(c.equipment_id, riyadhDateOf(c.inspected_at))
  }
  return buildRounds(units as Unit[], lastCheck, today, await fetchIsHoliday(today))
}

/**
 * Done, of what was expected: a daily round counts for today, any other for the
 * week from Saturday to Friday. A unit is expected when it was checked in that
 * time or falls due in it, so a holiday or a check every month is not a miss.
 * A unit whose date has passed is not done, even when it was checked on Saturday.
 * On a holiday no daily round is expected, whatever date the unit still carries.
 * `lastCheck` holds each unit's newest check of this week.
 */
export function buildRounds(
  units: Unit[],
  lastCheck: Map<string, string>,
  today: string,
  holiday: boolean,
): Row[] {
  const friday = datePlusDays(saturdayOf(today), 6)
  const rows = new Map<string, Row>()
  for (const u of units) {
    const daily = u.frequency === 'daily'
    const last = lastCheck.get(u.id)
    // checked this week, then due again and missed, is late and not done;
    // a wire rejected this week was checked, whatever its date
    const late = u.next_due_date < today && !u.out_of_service_at
    const done = daily ? last === today : last !== undefined && !late
    // a rejected wire waits for a manager, not for its round
    if (!done && (u.out_of_service_at || u.next_due_date > (daily ? today : friday))) continue
    if (!done && daily && holiday) continue
    const key = u.category + (daily ? '-day' : '-week')
    const row = rows.get(key) ?? { key, category: u.category, daily, cells: {} }
    const cell = (row.cells[u.location] ??= { done: 0, expected: 0 })
    cell.expected += 1
    if (done) cell.done += 1
    rows.set(key, row)
  }
  return [...rows.values()].sort(
    (a, b) =>
      ROUNDS.indexOf(a.category as EquipmentCategory) -
        ROUNDS.indexOf(b.category as EquipmentCategory) || Number(a.daily) - Number(b.daily),
  )
}

function Count({ cell }: { cell: Cell | undefined }) {
  if (!cell) return <span className="text-mute">–</span>
  return (
    <Badge tone={cell.done === cell.expected ? 'green' : cell.done === 0 ? 'red' : 'amber'}>
      {cell.done} {t.common.of} {cell.expected}
    </Badge>
  )
}

/** The week's rounds, a column for each factory; on a phone, a line for each round. */
export function RoundsThisWeek() {
  const today = todayRiyadh()
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['dashboard-counts', 'rounds', today],
    queryFn: () => fetchRounds(today),
  })

  if (isPending) return <Skeleton className="h-40 rounded-2xl" />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />
  // nothing of the kind is registered yet: say nothing rather than show an empty table
  if (data.length === 0) return null

  const start = saturdayOf(today)
  const name = (r: Row) => t.equipment.categories[r.category]
  const period = (r: Row) => (r.daily ? t.rounds.today : t.rounds.week)

  return (
    <section>
      <SectionTitle>{t.rounds.title}</SectionTitle>
      <p className="-mt-2 mb-3 text-sm text-mute">
        {formatDateOnly(start)} – {formatDateOnly(datePlusDays(start, 6))} · {t.rounds.hint}
      </p>

      <Card className="p-0 md:hidden">
        <ul className="divide-y divide-hair">
          {data.map((r) => {
            const cells = Object.entries(r.cells)
            const left = cells.filter(([, c]) => c.done < c.expected).map(([f]) => f)
            return (
              <li key={r.key} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-ink">{name(r)}</p>
                  <p className="text-sm text-mute">
                    {period(r)}
                    {left.length > 0 && ` · ${t.rounds.leftIn} ${left.join(', ')}`}
                  </p>
                </div>
                <Count
                  cell={{
                    done: cells.reduce((n, [, c]) => n + c.done, 0),
                    expected: cells.reduce((n, [, c]) => n + c.expected, 0),
                  }}
                />
              </li>
            )
          })}
        </ul>
      </Card>

      <Card className="hidden overflow-x-auto p-0 md:block">
        <table className={`${tableCls} w-full`}>
          <thead>
            <tr>
              <th>{t.rounds.round}</th>
              {FACTORIES.map((f) => (
                <th key={f}>{f}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.key}>
                <th scope="row" className="text-start">
                  {name(r)} <span className="font-normal text-mute">· {period(r)}</span>
                </th>
                {FACTORIES.map((f) => (
                  <td key={f}>
                    <Count cell={r.cells[f]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </section>
  )
}
