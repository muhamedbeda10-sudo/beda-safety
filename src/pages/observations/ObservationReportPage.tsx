import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import { OBS_LEVEL_HEX, obsLevel, obsOverdue, type HseObservation, type ObsLevel } from '../../lib/domain'
import { formatDateTime, todayRiyadh } from '../../lib/format'
import {
  fetchObservation,
  isMissingTable,
  linesOf,
  removeObservationPhotos,
  useSignedPhotos,
} from '../../lib/observations'
import { exportObservationExcel } from '../../lib/observationExcel'
import { Badge, ErrorBox, Spinner, btnDanger, btnPrimary, btnSecondary } from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'
import { OBS_DOC, OBS_SHIFT_DOC, obsDate } from '../../i18n/obsDoc'
import { ObsLevelBadge } from './ObsRiskMatrix'

const cell = 'border border-slate-900 px-2 py-1 align-top'
const label = `${cell} w-[22%] bg-slate-100 font-bold whitespace-pre-line text-[11px] leading-tight`

function Box({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span className="relative inline-flex items-center gap-1 whitespace-nowrap">
      <span
        aria-hidden
        className="inline-flex h-3.5 w-3.5 items-center justify-center border border-slate-900 text-[10px] font-black leading-none"
      >
        {on ? '✓' : ''}
      </span>
      <span>{children}</span>
      <span className="sr-only">{on ? '(✓)' : ''}</span>
    </span>
  )
}

function RiskBoxes({ level }: { level: ObsLevel | null }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {(['high', 'medium', 'low'] as const).map((lv) => (
        <span
          key={lv}
          className="rounded px-1"
          style={level === lv ? { backgroundColor: `#${OBS_LEVEL_HEX[lv]}` } : undefined}
        >
          <Box on={level === lv}>{OBS_DOC.levels[lv]}</Box>
        </span>
      ))}
    </div>
  )
}

function Lines({ text }: { text: string }) {
  const lines = linesOf(text)
  if (!lines.length) return <span className="text-slate-400">—</span>
  return (
    <>
      {lines.map((l, i) => (
        <span key={i} className="block" dir="auto">
          {l}
        </span>
      ))}
    </>
  )
}

function Photos({ paths, urls }: { paths: string[]; urls: Record<string, string> | undefined }) {
  if (!paths.length) {
    return (
      <div className="flex h-56 items-center justify-center border border-dashed border-slate-400 text-xs text-slate-400 print:h-60">
        {OBS_DOC.noPhoto}
      </div>
    )
  }
  const one = paths.length === 1
  // one or two photos use the full height; three or four go two by two
  const tall = paths.length <= 2
  return (
    <div className={`grid gap-1 ${one ? 'grid-cols-1' : 'grid-cols-2'}`}>
      {paths.map((p) => (
        <div key={p} className={`overflow-hidden bg-slate-100 ${tall ? 'h-60 print:h-64' : 'h-32 print:h-[7.5rem]'}`}>
          {urls?.[p] ? (
            <img src={urls[p]} alt="" className="h-full w-full object-contain" />
          ) : (
            <div className="skeleton h-full w-full" />
          )}
        </div>
      ))}
    </div>
  )
}

/** The sheet itself, laid out like the paper HSE OBSERVATION report. */
export function ObservationSheet({ o }: { o: HseObservation }) {
  const { data: urls } = useSignedPhotos([...o.before_photos, ...o.after_photos])
  const closed = o.status === 'closed'
  const afterLevel =
    o.after_likelihood && o.after_severity ? obsLevel(o.after_likelihood, o.after_severity) : null

  return (
    <div className="obs-sheet mx-auto max-w-[52rem] bg-white p-3 text-[12px] text-slate-900 print:max-w-none print:p-0" dir="ltr">
      {/* title */}
      <table className="w-full border-collapse">
        <tbody>
          <tr>
            <td className={`${cell} w-[28%] text-center align-middle`}>
              <p className="text-base font-extrabold" dir="ltr">
                <span className="text-[#153d7a]">Link</span>
                <span className="text-[#d71920]">Misr</span> International
              </p>
              <p className="text-[10px] font-bold">{OBS_DOC.dept}</p>
            </td>
            <td className={`${cell} text-center align-middle`}>
              <p className="text-lg font-black tracking-wide">{OBS_DOC.title}</p>
              <p className="text-sm font-bold" dir="rtl">{OBS_DOC.titleAr}</p>
            </td>
            <td className={`${cell} w-[20%] text-center align-middle text-[10px]`}>
              <p className="font-bold">{OBS_DOC.formCode}</p>
              <p dir="ltr" className="mt-0.5 text-sm font-extrabold">{o.report_no}</p>
            </td>
          </tr>
        </tbody>
      </table>

      {/* head */}
      <table className="w-full border-collapse border-t-0">
        <tbody>
          <tr>
            <td className={label}>{OBS_DOC.shift}</td>
            <td className={cell}>{OBS_SHIFT_DOC[o.shift] ?? o.shift}</td>
            <td className={label}>{OBS_DOC.date}</td>
            <td className={cell} dir="ltr">{obsDate(o.observed_on)}</td>
          </tr>
          <tr>
            <td className={label}>{OBS_DOC.factory}</td>
            <td className={cell}>linkmisr international {o.factory}</td>
            <td className={label}>{OBS_DOC.reportNo}</td>
            <td className={`${cell} font-bold`} dir="ltr">{o.report_no}</td>
          </tr>
        </tbody>
      </table>

      {/* before | after */}
      <table className="mt-2 w-full table-fixed border-collapse">
        <colgroup>
          <col className="w-[17%]" />
          <col className="w-[33%]" />
          <col className="w-[17%]" />
          <col className="w-[33%]" />
        </colgroup>
        <tbody>
          <tr>
            <td colSpan={2} className={`${cell} bg-red-50 text-center font-bold whitespace-pre-line`}>
              {OBS_DOC.before}
            </td>
            <td colSpan={2} className={`${cell} bg-emerald-50 text-center font-bold whitespace-pre-line`}>
              {OBS_DOC.after}
            </td>
          </tr>
          <tr>
            <td colSpan={2} className={`${cell} p-1`}>
              <Photos paths={o.before_photos} urls={urls} />
            </td>
            <td colSpan={2} className={`${cell} p-1`}>
              <Photos paths={o.after_photos} urls={urls} />
            </td>
          </tr>
          <tr>
            <td className={label}>{OBS_DOC.location}</td>
            <td className={cell} dir="auto">{o.location || '—'}</td>
            <td className={label}>{OBS_DOC.location}</td>
            <td className={cell} dir="auto">{o.after_location || (closed ? o.location : '') || '—'}</td>
          </tr>
          <tr>
            <td className={label}>{OBS_DOC.status}</td>
            <td className={cell}>
              <div className="flex gap-4">
                <Box on={closed}>{OBS_DOC.closed}</Box>
                <Box on={!closed}>{OBS_DOC.open}</Box>
              </div>
            </td>
            <td className={label}>{OBS_DOC.status}</td>
            <td className={cell}>
              <div className="flex flex-wrap gap-x-4">
                <Box on={closed}>{OBS_DOC.closed}</Box>
                <Box on={!closed}>{OBS_DOC.open}</Box>
                {closed && o.closed_on && <span dir="ltr">{obsDate(o.closed_on)}</span>}
              </div>
            </td>
          </tr>
          <tr>
            <td className={label}>{OBS_DOC.risk}</td>
            <td className={cell}>
              <RiskBoxes level={o.risk_level as ObsLevel} />
            </td>
            <td className={label}>{OBS_DOC.risk}</td>
            <td className={cell}>
              <RiskBoxes level={afterLevel} />
            </td>
          </tr>
          <tr>
            <td className={label}>{OBS_DOC.description}</td>
            <td className={cell}>
              <Lines text={o.description} />
            </td>
            <td className={label}>{OBS_DOC.description}</td>
            <td className={cell}>
              <Lines text={o.after_description} />
            </td>
          </tr>
          <tr>
            <td className={label}>{OBS_DOC.immediate}</td>
            <td className={cell}>
              <Lines text={o.immediate_action} />
            </td>
            <td className={label}>{OBS_DOC.responsible}</td>
            <td className={cell}>
              <span className="block" dir="auto">{o.responsible || '—'}</span>
              {o.due_date && (
                <span className="mt-1 block text-[11px]">
                  <span className="font-bold">{OBS_DOC.dueDate}: </span>
                  <span dir="ltr">{obsDate(o.due_date)}</span>
                </span>
              )}
            </td>
          </tr>
          <tr>
            <td className={label}>{OBS_DOC.corrective}</td>
            <td colSpan={3} className={cell}>
              <Lines text={o.corrective_action} />
            </td>
          </tr>
        </tbody>
      </table>

      {/* distribution + key */}
      <table className="mt-2 w-full border-collapse">
        <tbody>
          <tr>
            <td className={label}>{OBS_DOC.distribution}</td>
            <td className={cell} dir="auto">
              {o.distribution.length ? o.distribution.join('    ') : '—'}
            </td>
          </tr>
          <tr>
            <td className={label}>{OBS_DOC.observer}</td>
            <td className={cell} dir="auto">{o.observer_name || '—'}</td>
          </tr>
        </tbody>
      </table>
      <MatrixKey likelihood={o.likelihood} severity={o.severity} />
    </div>
  )
}

/** The 3 x 3 key under the sheet, with the observation's cell outlined. */
function MatrixKey({ likelihood, severity }: { likelihood: number; severity: number }) {
  return (
    <div className="mt-2 flex flex-wrap items-start gap-4 text-[10px]">
      <table className="border-collapse">
        <tbody>
          {[3, 2, 1].map((l) => (
            <tr key={l}>
              <td className="border border-slate-900 bg-slate-100 px-1 font-bold whitespace-pre-line">
                {OBS_DOC.likelihoods[l - 1]}
              </td>
              {[1, 2, 3].map((s) => {
                const lv = obsLevel(l, s)
                const mine = l === likelihood && s === severity
                return (
                  <td
                    key={s}
                    className={`h-6 w-12 border border-slate-900 text-center font-bold ${mine ? 'outline outline-[3px] -outline-offset-[3px] outline-slate-900' : ''}`}
                    style={{ backgroundColor: `#${OBS_LEVEL_HEX[lv]}` }}
                  >
                    {l * s}
                  </td>
                )
              })}
            </tr>
          ))}
          <tr>
            <td className="px-1 text-end font-bold">{OBS_DOC.lxs}</td>
            {[1, 2, 3].map((s) => (
              <td key={s} className="border border-slate-900 bg-slate-100 px-1 text-center font-bold whitespace-pre-line">
                {OBS_DOC.severities[s - 1]}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      <ul className="space-y-1">
        {(['high', 'medium', 'low'] as const).map((lv) => (
          <li key={lv} className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-5 border border-slate-900" style={{ backgroundColor: `#${OBS_LEVEL_HEX[lv]}` }} />
            <span className="font-bold">{OBS_DOC.levels[lv]}</span>
            <span>— {OBS_DOC.levelRange[lv]}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function ObservationReportPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { can, isAdmin } = useAuth()
  const canEdit = can('observations.edit')
  const [excelBusy, setExcelBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const { data: o, isPending, error: loadError, refetch } = useQuery({
    queryKey: ['observation', id],
    queryFn: () => fetchObservation(id!),
  })

  if (isPending) return <Spinner />
  if (loadError) {
    return (
      <ErrorBox
        message={isMissingTable(loadError) ? t.obs.pendingMigration : dbErrorMessage(loadError)}
        onRetry={() => void refetch()}
      />
    )
  }
  if (!o) return <ErrorBox message={t.obs.notFound} />

  async function downloadExcel() {
    if (!o) return
    setError(null)
    setExcelBusy(true)
    try {
      await exportObservationExcel(o)
    } catch (err) {
      setError(dbErrorMessage(err))
    } finally {
      setExcelBusy(false)
    }
  }

  async function reopen() {
    if (!o || !window.confirm(t.obs.reopenConfirm)) return
    setBusy(true)
    const { error: err } = await supabase
      .from('hse_observations')
      .update({ status: 'open', closed_on: null })
      .eq('id', o.id)
    setBusy(false)
    if (err) return setError(dbErrorMessage(err))
    await qc.invalidateQueries({ queryKey: ['observations'] })
    await qc.invalidateQueries({ queryKey: ['dashboard-observations'] })
    void refetch()
  }

  async function remove() {
    if (!o || !window.confirm(t.obs.deleteConfirm)) return
    setBusy(true)
    const { error: err } = await supabase.from('hse_observations').delete().eq('id', o.id)
    setBusy(false)
    if (err) return setError(dbErrorMessage(err))
    await removeObservationPhotos([...o.before_photos, ...o.after_photos])
    await qc.invalidateQueries({ queryKey: ['observations'] })
    await qc.invalidateQueries({ queryKey: ['dashboard-observations'] })
    navigate('/observations', { replace: true })
  }

  const overdue = obsOverdue(o, todayRiyadh())

  return (
    <div className="space-y-4">
      <style>{'@media print { @page { size: A4 portrait; margin: 8mm } main { padding: 0 !important; } }'}</style>

      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/observations" className={btnSecondary}>
            {t.common.back}
          </Link>
          <span className="text-lg font-extrabold text-ink" dir="ltr">{o.report_no}</span>
          <Badge tone={o.status === 'closed' ? 'green' : 'red'}>
            {o.status === 'closed' ? t.obs.closed : t.obs.open}
          </Badge>
          <ObsLevelBadge level={o.risk_level} />
          {overdue && <Badge tone="orange">{t.obs.overdue}</Badge>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <Link to={`/observations/${o.id}/edit`} className={btnSecondary}>
              {o.status === 'open' ? `${t.common.edit} / ${t.obs.closeAction}` : t.common.edit}
            </Link>
          )}
          {canEdit && o.status === 'closed' && (
            <button type="button" className={btnSecondary} disabled={busy} onClick={() => void reopen()}>
              {t.obs.reopen}
            </button>
          )}
          <button type="button" className={btnSecondary} disabled={excelBusy} onClick={() => void downloadExcel()}>
            {excelBusy ? t.obs.exporting : t.obs.exportExcel}
          </button>
          <button type="button" className={btnPrimary} onClick={() => window.print()}>
            {t.obs.exportPdf}
          </button>
          {isAdmin && (
            <button type="button" className={btnDanger} disabled={busy} onClick={() => void remove()}>
              {t.common.delete}
            </button>
          )}
        </div>
      </div>
      <p className="no-print text-xs text-mute">
        {t.obs.exportHint} · {t.obs.observer}: {o.observer_name || '—'} · {formatDateTime(o.created_at)}
      </p>
      {error && <ErrorBox message={error} />}

      <div className="relative overflow-x-auto rounded-2xl border border-hair shadow-soft print:overflow-visible print:rounded-none print:border-0 print:shadow-none">
        <div className="min-w-[44rem] print:min-w-0">
          <ObservationSheet o={o} />
        </div>
      </div>
    </div>
  )
}
