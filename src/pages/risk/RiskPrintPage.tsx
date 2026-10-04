import { Fragment } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type {
  RiskAssessment,
  RiskAssessmentRow,
  RiskAssessmentSection,
} from '../../lib/domain'
import { RISK_BAND_CLASS, riskBand } from '../../lib/domain'
import { formatDateOnly } from '../../lib/format'
import { Spinner, ErrorBox, btnPrimary, btnSecondary } from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'

async function fetchAll(id: string) {
  const [head, rows, sections] = await Promise.all([
    supabase.from('risk_assessments').select('*').eq('id', id).single(),
    supabase.from('risk_assessment_rows').select('*').eq('assessment_id', id).order('sort_order'),
    supabase
      .from('risk_assessment_sections')
      .select('*')
      .eq('assessment_id', id)
      .order('sort_order'),
  ])
  if (head.error) throw head.error
  if (rows.error) throw rows.error
  if (sections.error) throw sections.error
  return {
    head: head.data as RiskAssessment,
    rows: (rows.data ?? []) as RiskAssessmentRow[],
    sections: (sections.data ?? []) as RiskAssessmentSection[],
  }
}

function Score({ rating }: { rating: number }) {
  return (
    <span
      className={`inline-block rounded px-1 font-extrabold ${RISK_BAND_CLASS[riskBand(rating)]}`}
    >
      {rating}
    </span>
  )
}

const cell = 'border border-slate-900 p-1 align-top'

/**
 * The register as a sheet of paper: both languages in one table, landscape,
 * so a signed copy can go in the file and travel to site with the crew. The
 * control measures stay numbered, because the toolbox talk reads them out by
 * number.
 */
export function RiskPrintPage() {
  const { id } = useParams<{ id: string }>()
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['risk-print', id],
    queryFn: () => fetchAll(id!),
    enabled: !!id,
  })

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  const { head, rows, sections } = data
  const unfiled = rows.filter((r) => !r.section_id || !sections.some((x) => x.id === r.section_id))
  const groups: { section: RiskAssessmentSection | null; rows: RiskAssessmentRow[] }[] = [
    ...sections.map((section) => ({
      section,
      rows: rows.filter((r) => r.section_id === section.id),
    })),
    ...(unfiled.length > 0 ? [{ section: null, rows: unfiled }] : []),
  ].filter((g) => g.rows.length > 0)

  return (
    <div className="space-y-4">
      {/* the register is wide — give the printer the long edge of the page */}
      <style>{'@media print { @page { size: A4 landscape; margin: 8mm } }'}</style>

      <div className="no-print flex items-center justify-between gap-2">
        <Link to={`/risk/${id}`} className={btnSecondary}>
          {t.common.back}
        </Link>
        <button type="button" className={btnPrimary} onClick={() => window.print()}>
          {t.common.print}
        </button>
      </div>

      <div className="bg-white p-4 text-slate-900 print:p-0">
        <header className="border-b-4 border-double border-slate-900 pb-2">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-lg font-extrabold">{t.appName}</p>
              <p className="text-sm font-bold">{head.title}</p>
              {head.title_ar && (
                <p className="text-sm font-bold" dir="rtl">
                  {head.title_ar}
                </p>
              )}
            </div>
            <table className="text-xs">
              <tbody>
                <tr>
                  <td className="pe-2 font-bold">{t.risk.docNo}</td>
                  <td>{head.doc_no}</td>
                </tr>
                <tr>
                  <td className="pe-2 font-bold">{t.risk.assessedOn}</td>
                  <td dir="ltr">{formatDateOnly(head.assessed_on)}</td>
                </tr>
                {head.project_name && (
                  <tr>
                    <td className="pe-2 font-bold">{t.risk.projectName}</td>
                    <td dir="auto">{head.project_name}</td>
                  </tr>
                )}
                {head.location && (
                  <tr>
                    <td className="pe-2 font-bold">{t.risk.location}</td>
                    <td dir="auto">{head.location}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </header>

        <table className="mt-3 w-full border-collapse text-[9px] leading-tight">
          <thead>
            <tr className="bg-slate-100 text-center font-bold">
              <th className={`${cell} w-6`}>#</th>
              <th className={`${cell} w-28`}>{t.risk.task}</th>
              <th className={`${cell} w-28`}>{t.risk.hazard}</th>
              <th className={`${cell} w-28`}>{t.risk.riskCol}</th>
              <th className={`${cell} w-28`}>{t.risk.effect}</th>
              <th className={`${cell} w-10`}>{t.risk.initial}</th>
              <th className={cell}>{t.risk.controls}</th>
              <th className={`${cell} w-10`}>{t.risk.residual}</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <Fragment key={group.section?.id ?? 'unfiled'}>
                {group.section && (
                  <tr className="break-inside-avoid bg-slate-100">
                    <th colSpan={8} className={`${cell} text-start text-[10px]`}>
                      <span dir="auto">
                        {group.section.ref_no ? `${group.section.ref_no}. ` : ''}
                        {group.section.title}
                      </span>
                      {group.section.title_ar && (
                        <span className="float-end" dir="rtl">
                          {group.section.title_ar}
                        </span>
                      )}
                    </th>
                  </tr>
                )}
                {group.rows.map((r) => (
              <tr key={r.id} className="break-inside-avoid">
                <td className={`${cell} text-center font-bold`}>
                  {r.sort_order}
                </td>
                {(
                  [
                    [r.task, r.task_ar],
                    [r.hazard, r.hazard_ar],
                    [r.risk, r.risk_ar],
                    [r.effect, r.effect_ar],
                  ] as const
                ).map(([en, ar], i) => (
                  <td key={i} className={cell}>
                    <span className="block whitespace-pre-line" dir="auto">
                      {en}
                    </span>
                    {ar && (
                      <span
                        className="mt-0.5 block whitespace-pre-line border-t border-dotted border-slate-300 pt-0.5"
                        dir="rtl"
                      >
                        {ar}
                      </span>
                    )}
                  </td>
                ))}
                <td className={`${cell} text-center`}>
                  <Score rating={r.initial_r ?? 0} />
                  <span className="mt-0.5 block text-[8px]">
                    {r.initial_l}×{r.initial_s}
                  </span>
                </td>
                <td className={cell}>
                  <div className="grid grid-cols-2 gap-1.5">
                    <ol className="list-decimal ps-3" dir="auto">
                      {r.controls.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ol>
                    <ol className="list-decimal ps-3" dir="rtl">
                      {r.controls_ar.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ol>
                  </div>
                </td>
                <td className={`${cell} text-center`}>
                  <Score rating={r.residual_r ?? 0} />
                  <span className="mt-0.5 block text-[8px]">
                    {r.residual_l}×{r.residual_s}
                  </span>
                </td>
              </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>

        <div className="mt-4 grid grid-cols-2 gap-10 text-xs">
          {[t.risk.assessedBy, t.risk.approvedBy].map((label) => (
            <div key={label}>
              <p className="font-bold">{label}</p>
              <p className="mt-8 border-t border-slate-900 pt-1 text-[10px] text-slate-500">
                {t.common.name} / {t.common.date}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
