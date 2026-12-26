import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { FACTORIES } from '../../lib/domain'
import { todayRiyadh } from '../../lib/format'
import {
  FORM_ORDER,
  UNIT_SHORT,
  WASTE_FORMS,
  exportMonthlyForms,
  fetchYear,
  formatQuantity,
  monthlyForm,
  typeOf,
  type Pickup,
  type WasteForm,
} from '../../lib/waste'
import { Card, ErrorBox, SectionTitle, SkeletonList, btnSecondary, selectCls, tableCls } from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'
import { MONTHS, YearSelect, yearFrom } from './YearSelect'

function FormTable({ form, pickups }: { form: WasteForm; pickups: Pickup[] }) {
  const { columns, months, total } = monthlyForm(pickups, form)
  const name = (c: (typeof columns)[number]) =>
    `${typeOf(c.type)?.en}${c.unit ? `, ${UNIT_SHORT[c.unit]}` : ''}`
  const cell = (n: number | null) => (n === null ? <span className="text-mute">–</span> : formatQuantity(n))
  const used = columns.map((c, i) => ({ c, i })).filter(({ i }) => total[i] !== null)

  return (
    <section>
      <SectionTitle>
        {t.waste.groups[form]}{' '}
        <span className="text-sm font-normal text-mute">{WASTE_FORMS[form].code}</span>
      </SectionTitle>

      {/* a phone has no room for eight columns: a line for each month that has something */}
      <Card className="p-0 md:hidden">
        {used.length === 0 ? (
          <p className="px-4 py-3 text-sm text-mute">{t.waste.noneInForm}</p>
        ) : (
          <ul className="divide-y divide-hair">
            {[...months.map((m, i) => ({ name: MONTHS[i], row: m })), { name: t.waste.total, row: total }]
              .filter(({ row }) => row.some((n) => n !== null))
              .map(({ name: label, row }) => (
                <li key={label} className="px-4 py-3">
                  <p className="font-bold text-ink">{label}</p>
                  {used
                    .filter(({ i }) => row[i] !== null)
                    .map(({ c, i }) => (
                      <p key={i} className="flex justify-between gap-3 text-sm text-body">
                        <span>{typeOf(c.type)?.en}</span>
                        <span className="tabular-nums">
                          {cell(row[i])} {UNIT_SHORT[c.unit ?? ''] ?? ''}
                        </span>
                      </p>
                    ))}
                </li>
              ))}
          </ul>
        )}
      </Card>

      <Card className="hidden overflow-x-auto p-0 md:block">
        <table className={`${tableCls} w-full`}>
          <thead>
            <tr>
              <th>{t.waste.month}</th>
              {columns.map((c, i) => (
                <th key={i} className="text-end">
                  {name(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {months.map((row, m) => (
              <tr key={m}>
                <th scope="row" className="text-start font-normal">
                  {MONTHS[m]}
                </th>
                {row.map((n, i) => (
                  <td key={i} className="text-end tabular-nums">
                    {cell(n)}
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <th scope="row" className="text-start">
                {t.waste.total}
              </th>
              {total.map((n, i) => (
                <td key={i} className="text-end font-bold tabular-nums">
                  {cell(n)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </Card>
    </section>
  )
}

/** The department's three monthly forms, added up from the pickups of a year. */
export function WasteMonthlyPage() {
  const today = todayRiyadh()
  const [params, setParams] = useSearchParams()
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const year = yearFrom(params, today)
  const factory = params.get('factory') ?? ''

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['waste', 'year', year],
    queryFn: () => fetchYear(year),
  })
  const pickups = (data ?? []).filter((p) => !factory || p.factory === factory)

  async function onExport() {
    setExportError(null)
    setExporting(true)
    try {
      await exportMonthlyForms(pickups, year, factory)
    } catch (err) {
      setExportError(dbErrorMessage(err))
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-2 md:flex md:items-center">
        <div className="md:w-40">
          <YearSelect year={year} today={today} onChange={(y) => setParam('year', y)} />
        </div>
        <div className="md:w-48">
          <select aria-label={t.waste.factory} className={selectCls} value={factory} onChange={(e) => setParam('factory', e.target.value)}>
            <option value="">{t.waste.allFactories}</option>
            {FACTORIES.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          className={`${btnSecondary} col-span-2 md:ms-auto`}
          disabled={exporting || !data}
          onClick={() => void onExport()}
        >
          {t.waste.export}
        </button>
      </div>
      <p className="text-sm text-mute">
        {t.waste.monthlyHint} {t.waste.totalsHint}
      </p>
      {exportError && <ErrorBox message={exportError} />}
      {isPending ? (
        <SkeletonList />
      ) : error ? (
        <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />
      ) : (
        FORM_ORDER.map((f) => <FormTable key={f} form={f} pickups={pickups} />)
      )}
    </div>
  )
}
