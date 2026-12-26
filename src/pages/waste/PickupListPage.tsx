import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../../auth/AuthProvider'
import { FACTORIES } from '../../lib/domain'
import { formatDateOnly, todayRiyadh } from '../../lib/format'
import {
  UNIT_SHORT,
  WASTE_TYPES,
  exportPickups,
  fetchYear,
  formatQuantity,
  totalsOf,
  typeOf,
  type Pickup,
} from '../../lib/waste'
import {
  Badge,
  Card,
  EmptyState,
  ErrorBox,
  SkeletonList,
  btnPrimary,
  btnSecondary,
  inputCls,
  selectCls,
  tableCls,
} from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'
import { MONTHS, YearSelect, yearFrom } from './YearSelect'

function PickupState({ p }: { p: Pickup }) {
  if (p.cancelled_at) return <Badge tone="slate">{t.waste.cancelled}</Badge>
  return p.signed_forms.length > 0 ? (
    <Badge tone="green">{t.waste.attached}</Badge>
  ) : (
    <Badge tone="amber">{t.waste.missing}</Badge>
  )
}

function Lines({ p }: { p: Pickup }) {
  return (
    <span className={p.cancelled_at ? 'line-through' : ''}>
      {totalsOf([{ lines: p.lines, cancelled_at: null }])
        .map((l) => `${typeOf(l.type)?.en} ${formatQuantity(l.quantity)} ${UNIT_SHORT[l.unit]}`)
        .join(' · ')}
    </span>
  )
}

/** A year of trucks, filtered, added up and exported as it is shown. */
export function PickupListPage() {
  const { can } = useAuth()
  const navigate = useNavigate()
  const today = todayRiyadh()
  const [params, setParams] = useSearchParams()
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  const year = yearFrom(params, today)
  const q = params.get('q') ?? ''
  const month = params.get('month') ?? ''
  const factory = params.get('factory') ?? ''
  const type = params.get('type') ?? ''
  const company = params.get('company') ?? ''
  const form = params.get('form') ?? ''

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
    queryKey: ['waste', 'year', year],
    queryFn: () => fetchYear(year),
  })

  const needle = q.trim().toLowerCase()
  const shown = (data ?? []).filter((p) => {
    if (month && p.picked_on.slice(5, 7) !== month) return false
    if (factory && p.factory !== factory) return false
    if (type && !p.lines.some((l) => l.waste_type === type)) return false
    if (company && p.carrier_id !== company && p.receiver_id !== company) return false
    if (form === 'missing' && (p.cancelled_at || p.signed_forms.length > 0)) return false
    if (form === 'attached' && p.signed_forms.length === 0) return false
    if (!needle) return true
    return [p.pickup_no, p.carrier.name, p.receiver?.name, p.vehicle_no, p.driver_name, p.manifest_no, p.note]
      .join(' ')
      .toLowerCase()
      .includes(needle)
  })
  // with one kind chosen, only its quantities are added up
  const totals = totalsOf(shown).filter((x) => !type || x.type === type)

  const companies = new Map<string, string>()
  for (const p of data ?? []) {
    companies.set(p.carrier_id, p.carrier.name)
    if (p.receiver_id && p.receiver) companies.set(p.receiver_id, p.receiver.name)
  }
  const anyFilter = !!(q || month || factory || type || company || form)

  async function onExport() {
    setExportError(null)
    setExporting(true)
    try {
      const note = [
        String(year),
        month && MONTHS[Number(month) - 1],
        factory,
        type && typeOf(type)?.ar,
        company && companies.get(company),
        form && `${t.waste.formColumn}: ${form === 'missing' ? t.waste.missing : t.waste.attached}`,
        q && `"${q}"`,
      ]
        .filter(Boolean)
        .join(' · ')
      await exportPickups(shown, type, note, today)
    } catch (err) {
      setExportError(dbErrorMessage(err))
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          className={btnSecondary}
          disabled={exporting || shown.length === 0}
          onClick={() => void onExport()}
        >
          {t.waste.export}
        </button>
        {can('waste.edit') && (
          <Link to="/waste/new" className={btnPrimary}>
            {t.waste.add}
          </Link>
        )}
      </div>

      <Card className="space-y-3 p-4">
        <input
          type="search"
          dir="auto"
          className={inputCls}
          placeholder={t.waste.search}
          aria-label={t.waste.search}
          value={q}
          onChange={(e) => setParam('q', e.target.value)}
        />
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
          <YearSelect year={year} today={today} onChange={(y) => setParam('year', y)} />
          <select aria-label={t.waste.month} className={selectCls} value={month} onChange={(e) => setParam('month', e.target.value)}>
            <option value="">{t.waste.allMonths}</option>
            {MONTHS.map((m, i) => (
              <option key={m} value={String(i + 1).padStart(2, '0')}>
                {m}
              </option>
            ))}
          </select>
          <select aria-label={t.waste.factory} className={selectCls} value={factory} onChange={(e) => setParam('factory', e.target.value)}>
            <option value="">{t.waste.allFactories}</option>
            {FACTORIES.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
          <select aria-label={t.waste.allTypes} className={selectCls} value={type} onChange={(e) => setParam('type', e.target.value)}>
            <option value="">{t.waste.allTypes}</option>
            {WASTE_TYPES.map((x) => (
              <option key={x.key} value={x.key}>
                {x.en} {x.ar}
              </option>
            ))}
          </select>
          <select aria-label={t.waste.allCompanies} className={selectCls} value={company} onChange={(e) => setParam('company', e.target.value)}>
            <option value="">{t.waste.allCompanies}</option>
            {[...companies].map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <select aria-label={t.waste.formColumn} className={selectCls} value={form} onChange={(e) => setParam('form', e.target.value)}>
            <option value="">{t.waste.allForms}</option>
            <option value="missing">{t.waste.missing}</option>
            <option value="attached">{t.waste.attached}</option>
          </select>
        </div>
      </Card>

      {exportError && <ErrorBox message={exportError} />}

      {isPending ? (
        <SkeletonList />
      ) : error ? (
        <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />
      ) : shown.length === 0 ? (
        <EmptyState message={anyFilter ? t.waste.empty : t.waste.emptyYear} />
      ) : (
        <>
          {totals.length > 0 && (
            <Card className="p-4">
              <p className="text-sm font-bold text-ink">{t.waste.totals}</p>
              <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-body">
                {totals.map((x) => (
                  <li key={x.type + x.unit}>
                    {typeOf(x.type)?.en}{' '}
                    <b className="tabular-nums text-ink">
                      {formatQuantity(x.quantity)} {UNIT_SHORT[x.unit]}
                    </b>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-mute">{t.waste.totalsHint}</p>
            </Card>
          )}
          <p className="text-sm text-mute">
            {shown.length} {shown.length === 1 ? t.waste.pickup : t.waste.pickups}
          </p>

          <Card className="p-0 md:hidden">
            <ul className="divide-y divide-hair">
              {shown.map((p) => (
                <li key={p.id}>
                  <Link to={`/waste/${p.id}`} className="flex items-start gap-3 px-4 py-3 transition hover:bg-sunken">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-ink">{p.pickup_no}</p>
                      <p className="text-sm text-mute">
                        {formatDateOnly(p.picked_on)} · {p.factory} · <bdi>{p.carrier.name}</bdi>
                      </p>
                      <p className="text-sm text-body">
                        <Lines p={p} />
                      </p>
                    </div>
                    <PickupState p={p} />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="hidden overflow-x-auto p-0 md:block">
            <table className={`${tableCls} w-full`}>
              <thead>
                <tr>
                  <th>{t.waste.no}</th>
                  <th>{t.waste.pickedOn}</th>
                  <th>{t.waste.factory}</th>
                  <th>{t.waste.carrier}</th>
                  <th>{t.waste.quantities}</th>
                  <th>{t.waste.formColumn}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id} className="cursor-pointer hover:bg-sunken" onClick={() => navigate(`/waste/${p.id}`)}>
                    <td className="whitespace-nowrap font-bold">
                      <Link to={`/waste/${p.id}`} onClick={(e) => e.stopPropagation()}>
                        {p.pickup_no}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap">{formatDateOnly(p.picked_on)}</td>
                    <td className="whitespace-nowrap">{p.factory}</td>
                    <td>
                      <bdi>{p.carrier.name}</bdi>
                    </td>
                    <td>
                      <Lines p={p} />
                    </td>
                    <td>
                      <PickupState p={p} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  )
}
