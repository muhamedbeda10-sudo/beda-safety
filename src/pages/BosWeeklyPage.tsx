import { Fragment, useMemo } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { Equipment, EquipmentChecklistItem } from '../lib/domain'
import { BOS_FORM, BOS_GENERAL_ITEMS } from '../lib/domain'
import {
  datePlusDays,
  riyadhDateOf,
  riyadhDayRangeUtc,
  todayRiyadh,
  weekdayOf,
} from '../lib/format'
import { Spinner, ErrorBox, btnPrimary, btnSecondary } from '../components/ui'
import { t, dbErrorMessage } from '../i18n/ar'

/** The form's week runs Saturday → Friday. */
const DAY_NAMES = ['السبت', 'الأحد', 'الأثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة']

type Result = 'ok' | 'not_ok' | 'na'

interface AnswerRow {
  equipment_checklist_item_id: string | null
  item_text_snapshot: string
  result: string
  note: string | null
}

interface InspectionRow {
  id: string
  inspected_at: string
  inspector_name: string
  note: string | null
  profiles: { name: string } | null
  inspection_answers: AnswerRow[]
}

/** The Saturday on or before a date. */
function saturdayOf(date: string): string {
  return datePlusDays(date, -((weekdayOf(date) - 6 + 7) % 7))
}

function isIsoDate(v: string | null): v is string {
  return !!v && /^\d{4}-\d{2}-\d{2}$/.test(v)
}

function dm(date: string): string {
  return `${Number(date.slice(8, 10))}/${Number(date.slice(5, 7))}`
}

interface LinkedObservation {
  id: string
  report_no: string
  observed_on: string
  description: string
  corrective_action: string
  responsible: string
  status: string
}

async function fetchWeek(id: string, weekStart: string, withObservations: boolean) {
  const start = riyadhDayRangeUtc(weekStart).start
  const end = riyadhDayRangeUtc(datePlusDays(weekStart, 6)).end
  const [eqRes, itemsRes, insRes, obsRes] = await Promise.all([
    supabase.from('equipment').select('*').eq('id', id).maybeSingle(),
    supabase
      .from('equipment_checklist_items')
      .select('*')
      .eq('equipment_id', id)
      .eq('is_active', true)
      .order('sort_order'),
    supabase
      .from('inspections')
      .select(
        'id, inspected_at, inspector_name, note, profiles(name), inspection_answers(equipment_checklist_item_id, item_text_snapshot, result, note)',
      )
      .eq('equipment_id', id)
      .gte('inspected_at', start)
      .lt('inspected_at', end)
      .order('inspected_at', { ascending: true }),
    // observations raised from this department's walk-rounds that week
    withObservations
      ? supabase
          .from('hse_observations')
          .select('id, report_no, observed_on, description, corrective_action, responsible, status')
          .eq('equipment_id', id)
          .gte('observed_on', weekStart)
          .lte('observed_on', datePlusDays(weekStart, 6))
          .order('observed_on')
      : Promise.resolve({ data: [], error: null }),
  ])
  const err = eqRes.error ?? itemsRes.error ?? insRes.error
  if (err) throw err
  if (!eqRes.data) throw new Error(t.scan.notFound)
  return {
    equipment: eqRes.data as Equipment,
    items: (itemsRes.data ?? []) as EquipmentChecklistItem[],
    inspections: (insRes.data ?? []) as unknown as InspectionRow[],
    // a missing permission or an older database only hides this part
    observations: (obsRes.error ? [] : (obsRes.data ?? [])) as LinkedObservation[],
  }
}

interface SheetRow {
  key: string
  text: string
  general: boolean
  /** one entry per day of the week (Sat..Fri) */
  days: (Result | null)[]
  notes: string[]
}

/** Arabic part of a bilingual item, the way the paper form prints it. */
function arabicPart(text: string): { ar: string; en: string } {
  const i = text.indexOf(' — ')
  return i < 0 ? { ar: text, en: '' } : { ar: text.slice(0, i), en: text.slice(i + 3) }
}

function buildSheet(
  items: EquipmentChecklistItem[],
  inspections: InspectionRow[],
  weekStart: string,
) {
  const general = new Set(BOS_GENERAL_ITEMS)
  const dates = Array.from({ length: 7 }, (_, i) => datePlusDays(weekStart, i))

  // the latest walk-round of each day is the one the sheet shows
  const latestByDay: (InspectionRow | null)[] = dates.map(() => null)
  for (const ins of inspections) {
    const d = dates.indexOf(riyadhDateOf(ins.inspected_at))
    if (d >= 0) latestByDay[d] = ins // rows arrive oldest first
  }

  const rows: SheetRow[] = items.map((it) => ({
    key: it.id,
    text: it.item_text,
    general: general.has(it.item_text),
    days: dates.map(() => null),
    notes: [],
  }))
  const byId = new Map(rows.map((r) => [r.key, r]))
  const byText = new Map(rows.map((r) => [r.text, r]))

  latestByDay.forEach((ins, d) => {
    if (!ins) return
    for (const a of ins.inspection_answers ?? []) {
      let row =
        (a.equipment_checklist_item_id && byId.get(a.equipment_checklist_item_id)) ||
        byText.get(a.item_text_snapshot)
      if (!row) {
        // an item retired since — keep its answers on the sheet rather than lose them
        row = {
          key: `old:${a.item_text_snapshot}`,
          text: a.item_text_snapshot,
          general: general.has(a.item_text_snapshot),
          days: dates.map(() => null),
          notes: [],
        }
        rows.push(row)
        byText.set(row.text, row)
      }
      row.days[d] = a.result as Result
      if (a.note?.trim()) row.notes.push(`${DAY_NAMES[d]}: ${a.note.trim()}`)
    }
  })

  const generalRows = rows.filter((r) => r.general)
  const deptRows = rows.filter((r) => !r.general)

  const inspectors = new Map<string, string[]>()
  const generalNotes: string[] = []
  latestByDay.forEach((ins, d) => {
    if (!ins) return
    const who = ins.inspector_name || ins.profiles?.name || '—'
    inspectors.set(who, [...(inspectors.get(who) ?? []), DAY_NAMES[d]])
    if (ins.note?.trim()) generalNotes.push(`${DAY_NAMES[d]}: ${ins.note.trim()}`)
  })

  return {
    dates,
    generalRows,
    deptRows,
    visits: latestByDay.filter(Boolean).length,
    inspectors: [...inspectors.entries()],
    generalNotes,
  }
}

const datesIndex = (dates: string[], d: string) => dates.indexOf(d)

const cell = 'border border-slate-900 px-1 py-0.5 align-middle leading-tight print:py-0'
const head = `${cell} bg-slate-100 text-center font-bold`

function Mark({ value, yesCol }: { value: Result | null; yesCol: boolean }) {
  if (value === 'na') return yesCol ? <span className="text-[9px] text-slate-500">N/A</span> : null
  if (yesCol && value === 'ok') return <span className="font-extrabold text-emerald-700">✓</span>
  if (!yesCol && value === 'not_ok') return <span className="font-extrabold text-red-700">✗</span>
  return null
}

/**
 * The weekly F-HSE-06-11 sheet for one department, filled from that week's
 * walk-rounds: Saturday → Friday, yes / no per item, notes, who walked it.
 */
export function BosWeeklyPage() {
  const { id } = useParams<{ id: string }>()
  const [params, setParams] = useSearchParams()
  const requested = params.get('week')
  const weekStart = saturdayOf(isIsoDate(requested) ? requested : todayRiyadh())
  const thisWeek = saturdayOf(todayRiyadh())
  const { can } = useAuth()
  const withObs = can('observations.view')

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['bos-week', id, weekStart, withObs],
    queryFn: () => fetchWeek(id!, weekStart, withObs),
    enabled: !!id,
  })

  const sheet = useMemo(
    () => (data ? buildSheet(data.items, data.inspections, weekStart) : null),
    [data, weekStart],
  )

  if (isPending) return <Spinner />
  if (error || !data || !sheet)
    return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  const { equipment } = data
  const goTo = (week: string) => setParams({ week }, { replace: true })
  let n = 0

  const section = (label: string, rows: SheetRow[]) =>
    rows.length > 0 && (
      <>
        <tr>
          <td colSpan={17} className={`${cell} bg-slate-100 text-right font-extrabold`}>
            {label}
          </td>
        </tr>
        {rows.map((r) => {
          n += 1
          const { ar, en } = arabicPart(r.text)
          return (
            <tr key={r.key} className="break-inside-avoid">
              <td className={`${cell} text-center font-bold`}>{n}</td>
              <td className={`${cell} text-right`}>
                <span className="block font-semibold">{ar}</span>
                {en && (
                  <span dir="ltr" className="block text-left text-[8px] leading-none text-slate-600 print:text-[7px]">
                    {en}
                  </span>
                )}
              </td>
              {r.days.map((v, d) => (
                <Fragment key={d}>
                  <td className={`${cell} w-6 text-center`}>
                    <Mark value={v} yesCol />
                  </td>
                  <td className={`${cell} w-6 text-center`}>
                    <Mark value={v} yesCol={false} />
                  </td>
                </Fragment>
              ))}
              <td className={`${cell} text-right text-[9px]`}>
                {r.notes.map((x, i) => (
                  <span key={i} className="block">
                    {x}
                  </span>
                ))}
              </td>
            </tr>
          )
        })}
      </>
    )

  return (
    <div className="space-y-4">
      <style>
        {'@media print { @page { size: A4 landscape; margin: 6mm } main { padding: 0 !important; } }'}
      </style>

      <div className="no-print space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to={`/equipment/${equipment.id}`} className={btnSecondary}>
            {t.common.back}
          </Link>
          <div className="flex flex-wrap gap-2">
            {can('observations.edit') && (
              <Link to={`/observations/new?equipment=${equipment.id}`} className={btnSecondary}>
                {t.bos.addObservation}
              </Link>
            )}
            <button type="button" className={btnPrimary} onClick={() => window.print()}>
              {t.common.print}
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btnSecondary} onClick={() => goTo(datePlusDays(weekStart, -7))}>
            {t.bos.prevWeek}
          </button>
          {weekStart !== thisWeek && (
            <button type="button" className={btnSecondary} onClick={() => goTo(thisWeek)}>
              {t.bos.thisWeek}
            </button>
          )}
          <button
            type="button"
            className={btnSecondary}
            disabled={weekStart >= thisWeek}
            onClick={() => goTo(datePlusDays(weekStart, 7))}
          >
            {t.bos.nextWeek}
          </button>
          <span className="text-sm font-bold text-body">
            {sheet.visits > 0 ? `${sheet.visits} ${t.bos.visits}` : t.bos.noVisits}
          </span>
        </div>
        {equipment.inspection_mode !== 'checklist' && (
          <p className="rounded-xl bg-warn-tint p-3 text-sm font-semibold text-warn">
            {t.bos.notChecklist}
          </p>
        )}
        <p className="text-xs text-mute">{t.bos.printHint}</p>
      </div>

      <div dir="rtl" className="overflow-x-auto bg-white text-slate-900 print:overflow-visible">
        <table className="w-full min-w-[960px] border-collapse text-[10px] print:min-w-0 print:text-[9px]">
          <thead>
            <tr>
              <td colSpan={4} className={`${cell} text-center`}>
                <span dir="ltr" className="text-sm font-extrabold">
                  <span className="text-[#153d7a]">Link</span>
                  <span className="text-[#d71920]">Misr</span> International
                </span>
              </td>
              <td colSpan={9} className={`${cell} text-center`}>
                <p className="text-sm font-extrabold">{t.bos.titleAr}</p>
                <p dir="ltr" className="text-xs font-bold">
                  {t.bos.title}
                </p>
              </td>
              <td colSpan={4} className={`${cell} text-center font-bold`} dir="ltr">
                {t.bos.hse}
              </td>
            </tr>
            <tr>
              <td colSpan={8} className={`${cell} text-right`}>
                <b>القسم:</b> {equipment.name}{' '}
                <span dir="ltr" className="font-mono">
                  ({equipment.tag_number})
                </span>
                {equipment.location ? ` — ${equipment.location}` : ''}
                {equipment.area ? ` / ${equipment.area}` : ''}
              </td>
              <td colSpan={9} className={`${cell} text-right`}>
                <b>الأسبوع من تاريخ:</b> {sheet.dates[0].split('-').reverse().join('/')}
                {'   '}
                <b>حتى تاريخ:</b> {sheet.dates[6].split('-').reverse().join('/')}
              </td>
            </tr>
            <tr>
              <th rowSpan={3} className={`${head} w-7`}>
                م
              </th>
              <th rowSpan={3} className={head}>
                البند
              </th>
              {DAY_NAMES.map((d, i) => (
                <th key={d} colSpan={2} className={head}>
                  {d}
                  <span className="block text-[8px] font-normal">{dm(sheet.dates[i])}</span>
                </th>
              ))}
              <th rowSpan={3} className={`${head} w-40`}>
                {t.bos.notes}
              </th>
            </tr>
            <tr>
              {DAY_NAMES.map((d) => (
                <th key={d} colSpan={2} className={head}>
                  {t.bos.conforms}
                </th>
              ))}
            </tr>
            <tr>
              {DAY_NAMES.map((d) => (
                <Fragment key={d}>
                  <th className={head}>{t.bos.yes}</th>
                  <th className={head}>{t.bos.noAns}</th>
                </Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {section(t.bos.generalItems, sheet.generalRows)}
            {section(t.bos.deptItems, sheet.deptRows)}
            {sheet.generalNotes.length > 0 && (
              <tr>
                <td colSpan={17} className={`${cell} text-right`}>
                  <b>ملاحظات عامة:</b>{' '}
                  {sheet.generalNotes.map((x, i) => (
                    <span key={i} className="me-3">
                      {x}
                    </span>
                  ))}
                </td>
              </tr>
            )}
            {withObs && (
              <tr>
                <td colSpan={17} className={`${cell} py-1 text-right`}>
                  <b>{t.bos.observationsTitle}:</b>{' '}
                  {data.observations.length === 0 ? (
                    <span className="text-slate-600">{t.bos.noObservations}</span>
                  ) : (
                    <ol className="mt-0.5 list-inside list-decimal space-y-0.5">
                      {data.observations.map((o) => (
                        <li key={o.id}>
                          <Link to={`/observations/${o.id}`} className="font-bold underline print:no-underline">
                            {o.report_no}
                          </Link>{' '}
                          ({DAY_NAMES[datesIndex(sheet.dates, o.observed_on)] ?? o.observed_on}) — {o.description}
                          {o.corrective_action && <> · <b>{t.obs.correctiveAction}:</b> {o.corrective_action}</>}
                          {o.responsible && <> · <b>{t.obs.responsible}:</b> {o.responsible}</>}
                          {' · '}
                          <b>{o.status === 'closed' ? t.obs.closed : t.obs.open}</b>
                        </li>
                      ))}
                    </ol>
                  )}
                </td>
              </tr>
            )}
            <tr>
              <td colSpan={17} className={`${cell} py-2 text-right`}>
                <p className="font-extrabold">{t.bos.inspectedBy}</p>
                {sheet.inspectors.length === 0 ? (
                  <p className="mt-1">
                    {t.bos.name}: ........................ {t.bos.job}: ........................{' '}
                    {t.bos.signature}: ........................
                  </p>
                ) : (
                  sheet.inspectors.map(([who, days]) => (
                    <p key={who} className="mt-1">
                      <b>{t.bos.name}:</b> {who} <span className="text-slate-600">({days.join('، ')})</span>
                      {'   '}
                      <b>{t.bos.job}:</b> ........................{'   '}
                      <b>{t.bos.signature}:</b> ........................
                    </p>
                  ))
                )}
              </td>
            </tr>
            <tr dir="ltr">
              <td colSpan={6} className={`${cell} text-left`}>
                {t.bos.formCode}: <b>{BOS_FORM.code}</b>
              </td>
              <td colSpan={5} className={`${cell} text-center`}>
                {t.bos.issueNo}: <b>{BOS_FORM.issueNo}</b>
              </td>
              <td colSpan={6} className={`${cell} text-right`}>
                {t.bos.issueDate}: <b>{BOS_FORM.issueDate}</b>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}
