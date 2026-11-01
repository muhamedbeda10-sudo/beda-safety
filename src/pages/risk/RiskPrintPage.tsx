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
import { pickLists, pickText, useRiskLang } from '../../lib/riskLang'
import { docLabel, docLabelParts } from '../../i18n/riskDoc'
import { RiskLangToggle } from './RiskLangToggle'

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
  const lang = useRiskLang()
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
        <div className="flex flex-wrap items-center gap-2">
          <RiskLangToggle />
          <button type="button" className={btnPrimary} onClick={() => window.print()}>
            {t.common.print}
          </button>
        </div>
      </div>

      <div className="bg-white p-4 text-slate-900 print:p-0" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
        <header className="border-b-4 border-double border-slate-900 pb-2">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-lg font-extrabold" dir="ltr">
                {t.appName}
              </p>
              {pickText(lang, head.title, head.title_ar).map((part, i) => (
                <p key={i} className="text-sm font-bold" dir={part.ar ? 'rtl' : 'auto'}>
                  {part.text}
                </p>
              ))}
            </div>
            <table className="text-xs">
              <tbody>
                <tr>
                  <td className="pe-2 font-bold">{docLabel(lang, 'docNo')}</td>
                  <td>{head.doc_no}</td>
                </tr>
                <tr>
                  <td className="pe-2 font-bold">{docLabel(lang, 'assessedOn')}</td>
                  <td dir="ltr">{formatDateOnly(head.assessed_on)}</td>
                </tr>
                {head.project_name && (
                  <tr>
                    <td className="pe-2 font-bold">{docLabel(lang, 'projectName')}</td>
                    <td dir="auto">{head.project_name}</td>
                  </tr>
                )}
                {head.location && (
                  <tr>
                    <td className="pe-2 font-bold">{docLabel(lang, 'location')}</td>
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
              {(
                [
                  ['task', 'w-28'],
                  ['hazard', 'w-28'],
                  ['risk', 'w-28'],
                  ['effect', 'w-28'],
                  ['initial', 'w-12'],
                  ['controls', ''],
                  ['residual', 'w-12'],
                ] as const
              ).map(([key, w]) => (
                <th key={key} className={`${cell} ${w}`}>
                  {docLabelParts(lang, key).map((label, i) => (
                    <span key={i} className="block" dir={i === 1 || lang === 'ar' ? 'rtl' : 'ltr'}>
                      {label}
                    </span>
                  ))}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <Fragment key={group.section?.id ?? 'unfiled'}>
                {group.section && (
                  <tr className="break-inside-avoid bg-slate-100">
                    <th colSpan={8} className={`${cell} text-start text-[10px]`}>
                      {group.section.ref_no && (
                        <span className="me-1">
                          {group.section.ref_no}.
                        </span>
                      )}
                      {pickText(lang, group.section.title, group.section.title_ar).map(
                        (part, i) => (
                          <span
                            key={i}
                            className={i > 0 ? 'float-end' : undefined}
                            dir={part.ar ? 'rtl' : 'auto'}
                          >
                            {part.text}
                          </span>
                        ),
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
                    {pickText(lang, en, ar).map((part, j) => (
                      <span
                        key={j}
                        className={`block whitespace-pre-line ${
                          j > 0 ? 'mt-0.5 border-t border-dotted border-slate-300 pt-0.5' : ''
                        }`}
                        dir={part.ar ? 'rtl' : 'auto'}
                      >
                        {part.text}
                      </span>
                    ))}
                  </td>
                ))}
                <td className={`${cell} text-center`}>
                  <Score rating={r.initial_r ?? 0} />
                  <span className="mt-0.5 block text-[8px]">
                    {r.initial_l}×{r.initial_s}
                  </span>
                </td>
                <td className={cell}>
                  {(() => {
                    const lists = pickLists(lang, r.controls, r.controls_ar)
                    return (
                      <div className={`grid gap-1.5 ${lists.length > 1 ? 'grid-cols-2' : ''}`}>
                        {lists.map((list, li) => (
                          <ol key={li} className="list-decimal ps-3" dir={list.ar ? 'rtl' : 'ltr'}>
                            {list.items.map((c, i) => (
                              <li key={i}>{c}</li>
                            ))}
                          </ol>
                        ))}
                      </div>
                    )
                  })()}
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
          {[docLabel(lang, 'assessedBy'), docLabel(lang, 'approvedBy')].map((label) => (
            <div key={label}>
              <p className="font-bold">{label}</p>
              <p className="mt-8 border-t border-slate-900 pt-1 text-[10px] text-slate-500">
                {docLabel(lang, 'name', ' · ')} / {docLabel(lang, 'date', ' · ')}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
