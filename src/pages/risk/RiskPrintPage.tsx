import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type {
  RiskAssessment,
  RiskAssessmentRow,
  RiskAssessmentSection,
} from '../../lib/domain'
import {
  CONTROL_TYPES,
  RISK_CATEGORIES,
  RISK_LIKELIHOOD,
  RISK_SEVERITY,
  formBandColor,
} from '../../lib/domain'
import { formatDateOnly } from '../../lib/format'
import { Spinner, ErrorBox, btnPrimary, btnSecondary } from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'
import { useRiskLang, type RiskLang } from '../../lib/riskLang'
import { buildFormModel, linesOf, type FormModel } from '../../lib/riskForm'
import { exportRiskExcel } from '../../lib/riskExcel'
import {
  CONTROL_TYPE_LABEL,
  FORM_CODE,
  FORM_ISSUE_DATE,
  FORM_ISSUE_NO,
  FORM_LIKELIHOOD_AR,
  FORM_SEVERITY_AR,
  RISK_CATEGORY_LABEL,
  defLine,
  formLabel,
  formLabelOne,
} from '../../i18n/riskDoc'
import { RiskLangToggle } from './RiskLangToggle'
import { fetchRiskNames, riskWriters } from './RiskApproval'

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
    names: await fetchRiskNames(head.data as RiskAssessment),
    rows: (rows.data ?? []) as RiskAssessmentRow[],
    sections: (sections.data ?? []) as RiskAssessmentSection[],
  }
}

const cell = 'border border-slate-900 px-1 py-0.5 align-middle'
const head = `${cell} bg-slate-100 text-center font-bold whitespace-pre-line`

function band(r: number): CSSProperties {
  return { backgroundColor: `#${formBandColor(r)}` }
}

/** Multi-line text as the sheet shows it, each language in its own direction. */
function Lines({ text }: { text: string }) {
  if (!text) return null
  return (
    <>
      {text.split('\n').map((line, i) => (
        <span key={i} className="block" dir="auto">
          {line}
        </span>
      ))}
    </>
  )
}

function Wordmark() {
  return (
    <span dir="ltr" className="font-extrabold">
      <span className="text-[#153d7a]">Link</span>
      <span className="text-[#d71920]">Misr</span> International
    </span>
  )
}

/** The form's head: who, what, where and when. */
function FormHeader({ lang, model }: { lang: RiskLang; model: FormModel }) {
  return (
    <table className="w-full border-collapse text-[10px]">
      <tbody>
        <tr>
          <td rowSpan={2} className={`${cell} w-[22%] text-center`}>
            <p className="text-sm">
              <Wordmark />
            </p>
            <p className="mt-1 whitespace-pre-line font-bold">{formLabel(lang, 'dept')}</p>
          </td>
          <td colSpan={3} className={`${cell} text-center text-base font-extrabold`}>
            <Lines text={model.title.replace(/ — /g, '\n')} />
          </td>
        </tr>
        <tr>
          <td className={cell}>
            <span className="font-bold">{formLabelOne(lang, 'projectName')}</span>{' '}
            <span dir="auto">{model.projectName}</span>
            {model.location && (
              <>
                {' · '}
                <span className="font-bold">{formLabelOne(lang, 'location')}</span>{' '}
                <span dir="auto">{model.location}</span>
              </>
            )}
          </td>
          <td className={`${cell} w-[18%]`}>
            <span className="font-bold">{formLabelOne(lang, 'date')}</span>{' '}
            <span dir="ltr">{model.date}</span>
          </td>
          <td className={`${cell} w-[12%]`}>
            <span className="font-bold">{formLabelOne(lang, 'docNo')}</span> {model.docNo}
          </td>
        </tr>
      </tbody>
    </table>
  )
}

/** The register itself: one line per control measure, hazards stretched across them. */
function FormTable({ lang, model }: { lang: RiskLang; model: FormModel }) {
  return (
    <table className="mt-2 w-full border-collapse text-[9px] leading-tight">
      <thead>
        <tr>
          <th rowSpan={2} className={`${head} w-6`}>{formLabel(lang, 'no')}</th>
          <th rowSpan={2} className={`${head} w-[10%]`}>{formLabel(lang, 'task')}</th>
          <th rowSpan={2} className={`${head} w-[10%]`}>{formLabel(lang, 'hazard')}</th>
          <th rowSpan={2} className={`${head} w-[9%]`}>{formLabel(lang, 'risk')}</th>
          <th rowSpan={2} className={`${head} w-[9%]`}>{formLabel(lang, 'effect')}</th>
          <th rowSpan={2} className={`${head} w-10`}>{formLabel(lang, 'category')}</th>
          <th colSpan={3} className={head}>{formLabel(lang, 'initial')}</th>
          <th rowSpan={2} className={head}>{formLabel(lang, 'controls')}</th>
          <th rowSpan={2} className={`${head} w-12`}>{formLabel(lang, 'controlType')}</th>
          <th colSpan={3} className={head}>{formLabel(lang, 'residual')}</th>
        </tr>
        <tr>
          {[0, 1].map((k) => (
            <Fragment key={k}>
              <th className={`${head} w-7`}>{formLabel(lang, 'l')}</th>
              <th className={`${head} w-7`}>{formLabel(lang, 's')}</th>
              <th className={`${head} w-9`}>{formLabel(lang, 'r')}</th>
            </Fragment>
          ))}
        </tr>
      </thead>
      <tbody>
        {model.sections.map((sec) =>
          sec.hazards.map((h, hi) =>
            h.controls.map((c, ci) => {
              const first = ci === 0
              const span = h.controls.length
              return (
                <tr key={`${h.id}-${ci}`}>
                  {hi === 0 && first && (
                    <td rowSpan={sec.lines} className={`${cell} text-center font-bold`}>
                      {sec.no}
                    </td>
                  )}
                  {first && h.taskSpanHazards > 0 && (
                    <td
                      rowSpan={linesOf(sec.hazards, hi, h.taskSpanHazards)}
                      className={`${cell} text-center font-semibold`}
                    >
                      <Lines text={h.task} />
                    </td>
                  )}
                  {first && (
                    <>
                      {[h.hazard, h.risk, h.effect].map((v, i) => (
                        <td key={i} rowSpan={span} className={`${cell} text-center`}>
                          <Lines text={v} />
                        </td>
                      ))}
                      <td rowSpan={span} className={`${cell} text-center font-bold`}>
                        <Lines text={h.category} />
                      </td>
                      <td rowSpan={span} className={`${cell} text-center font-bold`}>
                        {h.initial.l}
                      </td>
                      <td rowSpan={span} className={`${cell} text-center font-bold`}>
                        {h.initial.s}
                      </td>
                      <td
                        rowSpan={span}
                        className={`${cell} text-center text-[11px] font-extrabold`}
                        style={band(h.initial.r)}
                      >
                        {h.initial.r}
                      </td>
                    </>
                  )}
                  <td className={cell}>
                    {c.text && (
                      <span className="flex gap-1">
                        <span className="font-bold">{ci + 1}.</span>
                        <span className="min-w-0 flex-1">
                          <Lines text={c.text} />
                        </span>
                      </span>
                    )}
                  </td>
                  <td className={`${cell} text-center font-bold`}>
                    <Lines text={c.type.split('').join('\n')} />
                  </td>
                  {first && (
                    <>
                      <td rowSpan={span} className={`${cell} text-center font-bold`}>
                        {h.residual.l}
                      </td>
                      <td rowSpan={span} className={`${cell} text-center font-bold`}>
                        {h.residual.s}
                      </td>
                      <td
                        rowSpan={span}
                        className={`${cell} text-center text-[11px] font-extrabold`}
                        style={band(h.residual.r)}
                      >
                        {h.residual.r}
                      </td>
                    </>
                  )}
                </tr>
              )
            }),
          ),
        )}
      </tbody>
    </table>
  )
}

function Box({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border border-slate-900">
      <p className="whitespace-pre-line border-b border-slate-900 bg-slate-100 px-1.5 py-0.5 font-bold">
        {title}
      </p>
      <div className="space-y-0.5 px-1.5 py-1">{children}</div>
    </div>
  )
}

/**
 * The second half of the form, under the register: the key to every letter in
 * it, who sat on the study, and the matrix the numbers came from.
 */
function FormMatrix({ lang, model }: { lang: RiskLang; model: FormModel }) {
  const sevLabel = (i: number) =>
    lang === 'en'
      ? RISK_SEVERITY[i]
      : lang === 'ar'
        ? FORM_SEVERITY_AR[i]
        : `${RISK_SEVERITY[i]}\n${FORM_SEVERITY_AR[i]}`
  const likLabel = (i: number) =>
    lang === 'en'
      ? RISK_LIKELIHOOD[i]
      : lang === 'ar'
        ? FORM_LIKELIHOOD_AR[i]
        : `${RISK_LIKELIHOOD[i]}\n${FORM_LIKELIHOOD_AR[i]}`

  return (
    <section className="mt-4 break-inside-avoid text-[9px] leading-tight">
      <p className="border border-slate-900 bg-slate-100 py-1 text-center text-[11px] font-extrabold whitespace-pre-line">
        {formLabel(lang, 'phr')}
      </p>

      <p className="mt-2 font-bold whitespace-pre-line">{formLabel(lang, 'definitions')}</p>
      <div className="mt-1 grid grid-cols-3 gap-2">
        <Box title={formLabel(lang, 'controlTypeHead')}>
          {CONTROL_TYPES.map((c) => (
            <p key={c} dir="auto">
              {defLine(lang, c, CONTROL_TYPE_LABEL[c])}
            </p>
          ))}
        </Box>
        <Box title={formLabel(lang, 'riskClass')}>
          <p className="whitespace-pre-line">{formLabel(lang, 'probability')}</p>
          <p className="whitespace-pre-line">{formLabel(lang, 'severityDef')}</p>
          <p>R = P × S</p>
        </Box>
        <Box title={formLabel(lang, 'categoryHead')}>
          {RISK_CATEGORIES.map((c) => (
            <p key={c} dir="auto">
              {defLine(lang, c, RISK_CATEGORY_LABEL[c])}
            </p>
          ))}
        </Box>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-4">
        <div>
          <p className="font-bold whitespace-pre-line">{formLabel(lang, 'studyTeam')}</p>
          <table className="mt-1 w-full border-collapse">
            <thead>
              <tr>
                {(['memberName', 'memberTitle', 'memberSign'] as const).map((k) => (
                  <th key={k} className={head}>
                    {formLabel(lang, k)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[0, 1, 2, 3, 4].map((i) => (
                <tr key={i}>
                  <td className={`${cell} h-6`} />
                  <td className={cell} />
                  <td className={cell} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div>
          <table className="w-full border-collapse text-center">
            <thead>
              <tr>
                <th className={head}>
                  {formLabelOne(lang, 'likelihood')} \ {formLabelOne(lang, 'severity')}
                </th>
                {RISK_SEVERITY.map((_, s) => (
                  <th key={s} className={head}>
                    {sevLabel(s)}
                    <span className="block">({s + 1})</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {RISK_LIKELIHOOD.map((_, l) => (
                <tr key={l}>
                  <th className={`${head} whitespace-pre-line`}>
                    {likLabel(l)} ({l + 1})
                  </th>
                  {RISK_SEVERITY.map((__, s) => {
                    const r = (l + 1) * (s + 1)
                    return (
                      <td key={s} className={`${cell} text-[11px] font-extrabold`} style={band(r)}>
                        {r}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <table className="mt-3 w-full border-collapse text-center">
        <tbody>
          <tr>
            <th className={head}>{formLabel(lang, 'writtenBy')}</th>
            <td className={`${cell} whitespace-pre-line [unicode-bidi:plaintext]`}>
              {model.written}
            </td>
            <th className={head}>{formLabel(lang, 'approvedBy')}</th>
            <td className={`${cell} whitespace-pre-line [unicode-bidi:plaintext]`}>
              {model.approved || formLabel(lang, 'notApproved')}
            </td>
          </tr>
        </tbody>
      </table>

      <table className="mt-3 w-full border-collapse text-center">
        <tbody>
          <tr>
            <th className={head}>{formLabel(lang, 'formCode')}</th>
            <td className={cell} dir="ltr">
              {FORM_CODE}
            </td>
            <th className={head}>{formLabel(lang, 'issueNo')}</th>
            <td className={cell}>{FORM_ISSUE_NO}</td>
            <th className={head}>{formLabel(lang, 'issueDate')}</th>
            <td className={cell} dir="ltr">
              {FORM_ISSUE_DATE}
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  )
}

// A4 landscape less the 7 mm margins, in CSS pixels (96 per inch)
const MM = 96 / 25.4
const PAGE_W = (297 - 14) * MM
// a little short of the full height, so rounding never spills one line over
const PAGE_H = (210 - 14) * MM - 6
const ONE_PAGE_KEY = 'linkmisr.riskOnePage'
// below this the text is too small to read on paper, so print across pages instead
export const MIN_FIT_SCALE = 0.4
// print renders text a hair wider than the screen does; leave room for it
const SAFETY = 0.96

function readOnePage(): boolean {
  try {
    return localStorage.getItem(ONE_PAGE_KEY) !== '0'
  } catch {
    return true
  }
}

/**
 * How far the sheet has to shrink to fit one page. Shrinking the sheet also
 * widens it in CSS pixels, so its text rewraps into fewer lines and it gets
 * shorter again — settle that by repeating the measurement a few times.
 */
function fitScale(sheet: HTMLElement): { scale: number; height: number } {
  const before = sheet.style.cssText
  sheet.style.padding = '0'
  sheet.style.minWidth = '0'
  let scale = 1
  for (let i = 0; i < 5; i++) {
    sheet.style.width = `${PAGE_W / scale}px`
    const next = Math.min(1, PAGE_H / sheet.scrollHeight)
    if (Math.abs(next - scale) < 0.005) {
      scale = next
      break
    }
    scale = next
  }
  // one more check at the settled width, so the result is never too tall
  sheet.style.width = `${PAGE_W / scale}px`
  scale = Math.min(scale, PAGE_H / sheet.scrollHeight, 1)
  scale = Math.floor(scale * SAFETY * 1000) / 1000
  sheet.style.width = `${PAGE_W / scale}px`
  const height = sheet.scrollHeight
  sheet.style.cssText = before
  return { scale, height }
}

/**
 * The register as the company form (F-HSE-01-01): the sheet to print or save
 * as PDF, and the same layout as an Excel file. Either comes out in English,
 * Arabic or both, following the register's language switch, with the matrix
 * and its key underneath.
 */
export function RiskPrintPage() {
  const { id } = useParams<{ id: string }>()
  const lang = useRiskLang()
  const [excelBusy, setExcelBusy] = useState(false)
  const [excelError, setExcelError] = useState<string | null>(null)
  const [onePage, setOnePageState] = useState(readOnePage)
  const sheetRef = useRef<HTMLDivElement>(null)
  const fitStyleRef = useRef<HTMLStyleElement>(null)
  const onePageRef = useRef(onePage)
  onePageRef.current = onePage
  // what one page would cost, shown before anyone prints
  const [fit, setFit] = useState<number | null>(null)

  function setOnePage(v: boolean) {
    setOnePageState(v)
    try {
      localStorage.setItem(ONE_PAGE_KEY, v ? '1' : '0')
    } catch {
      /* private mode — it lasts until the tab closes */
    }
  }

  // Written straight into the style tag rather than through state: the browser
  // takes its snapshot as soon as beforeprint returns, before React would render.
  function applyFit() {
    const tag = fitStyleRef.current
    const sheet = sheetRef.current
    if (!tag || !sheet) return
    if (!onePageRef.current) {
      tag.textContent = ''
      return
    }
    const { scale: s, height } = fitScale(sheet)
    // A transform, not zoom: Chrome decides page breaks on a zoomed element's
    // unzoomed height. The box around it is cut to the shrunk height, so the
    // printer only ever sees something one page tall.
    tag.textContent =
      s >= 1 || s < MIN_FIT_SCALE
        ? ''
        : `@media print {
            .risk-fit { width: ${PAGE_W.toFixed(1)}px; height: ${Math.ceil(height * s) + 1}px; overflow: hidden !important; }
            .risk-sheet { width: ${(PAGE_W / s).toFixed(1)}px !important; transform: scale(${s}); transform-origin: top left; }
          }`
  }

  // Ctrl+P and the browser's own print menu go through here too
  useEffect(() => {
    window.addEventListener('beforeprint', applyFit)
    return () => window.removeEventListener('beforeprint', applyFit)
  })

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['risk-print', id],
    queryFn: () => fetchAll(id!),
    enabled: !!id,
  })

  const loaded = !!data
  useEffect(() => {
    if (!loaded) return
    const raf = requestAnimationFrame(() => {
      if (sheetRef.current) setFit(fitScale(sheetRef.current).scale)
    })
    return () => cancelAnimationFrame(raf)
  }, [loaded, lang])

  const fitsOnePage = fit !== null && fit >= MIN_FIT_SCALE

  // "Save as PDF" names the file after the page title
  const docNo = data?.head.doc_no
  useEffect(() => {
    if (docNo == null) return
    const before = document.title
    document.title = `Risk Assessment ${docNo}`
    return () => {
      document.title = before
    }
  }, [docNo])

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  const model = buildFormModel(
    lang,
    data.head,
    data.rows,
    data.sections,
    formatDateOnly,
    riskWriters(data.head, data.names),
    (data.head.approved_by && data.names[data.head.approved_by]) || '',
  )

  async function downloadExcel() {
    setExcelError(null)
    setExcelBusy(true)
    try {
      await exportRiskExcel(model, lang, { onePage: onePage && fit !== null && fit >= MIN_FIT_SCALE })
    } catch (e) {
      setExcelError(e instanceof Error ? e.message : String(e))
    } finally {
      setExcelBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* the register is wide — give the printer the long edge of the page, and
          drop the app frame's padding so the sheet starts at the margin */}
      <style>
        {'@media print { @page { size: A4 landscape; margin: 7mm } main { padding: 0 !important; } }'}
      </style>
      <style ref={fitStyleRef} />

      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Link to={`/risk/${id}`} className={btnSecondary}>
          {t.common.back}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <RiskLangToggle />
          <button
            type="button"
            className={btnSecondary}
            disabled={excelBusy}
            onClick={() => void downloadExcel()}
          >
            {excelBusy ? t.risk.exporting : t.risk.exportExcel}
          </button>
          <button
            type="button"
            className={btnPrimary}
            onClick={() => {
              applyFit()
              window.print()
            }}
          >
            {t.risk.exportPdf}
          </button>
        </div>
      </div>
      <label className="no-print flex items-center gap-2 text-sm font-semibold text-body">
        <input
          type="checkbox"
          className="h-5 w-5 accent-brand"
          checked={onePage}
          onChange={(e) => setOnePage(e.target.checked)}
        />
        {t.risk.onePage}
        <span className="font-normal text-faint">
          ·{' '}
          {!onePage || fit === null
            ? t.risk.onePageHint
            : fitsOnePage
              ? t.risk.onePageAt(Math.round(Math.min(1, fit) * 100))
              : t.risk.onePageTooLong}
        </span>
      </label>
      <p className="no-print text-xs text-mute">{t.risk.exportHint}</p>
      {excelError && <ErrorBox message={excelError} />}

      <div className="risk-fit overflow-x-auto print:overflow-visible" dir="ltr">
        <div
          ref={sheetRef}
          className="risk-sheet min-w-[60rem] bg-white p-3 text-slate-900 print:min-w-0 print:p-0"
          dir={lang === 'ar' ? 'rtl' : 'ltr'}
        >
          <FormHeader lang={lang} model={model} />
          <FormTable lang={lang} model={model} />
          {model.sections.length === 0 && (
            <p className="border border-t-0 border-slate-900 p-3 text-center text-xs">
              {t.risk.noRows}
            </p>
          )}
          <FormMatrix lang={lang} model={model} />
        </div>
      </div>
    </div>
  )
}
